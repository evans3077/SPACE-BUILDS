import type {
  CurrencyConfig,
  ShippingMethodQuote,
  ShippingQuoteResult,
  ShippingRuleConfig,
} from '../src/types';

export function createDefaultShippingRules(storeCity = 'Austin, TX'): ShippingRuleConfig {
  return {
    enabled: true,
    restrictedCountries: [],
    defaultZoneId: 'us-domestic',
    reservationTtlMinutes: 15,
    zones: [
      {
        id: 'us-domestic',
        name: 'United States Standard',
        countries: ['US'],
        flatRateUsd: 19,
        freeShippingThresholdUsd: 1500,
        estimatedDeliveryWindow: '3–5 business days',
        isActive: true,
      },
      {
        id: 'uk-europe',
        name: 'United Kingdom & Europe',
        countries: ['GB', 'UK', 'IE', 'DE', 'FR', 'NL', 'ES', 'IT', 'SE', 'NO', 'DK', 'CH'],
        flatRateUsd: 35,
        freeShippingThresholdUsd: 2000,
        estimatedDeliveryWindow: '5–8 business days',
        isActive: true,
      },
      {
        id: 'east-africa',
        name: 'East Africa Express',
        countries: ['KE', 'TZ', 'UG', 'RW'],
        flatRateUsd: 22,
        freeShippingThresholdUsd: 1400,
        estimatedDeliveryWindow: '2–5 business days',
        isActive: true,
      },
      {
        id: 'international-standard',
        name: 'International Standard',
        countries: ['*'],
        flatRateUsd: 49,
        freeShippingThresholdUsd: 2500,
        estimatedDeliveryWindow: '7–12 business days',
        isActive: true,
      },
      {
        id: 'local-pickup',
        name: `Local Pickup (${storeCity})`,
        countries: ['*'],
        flatRateUsd: 0,
        estimatedDeliveryWindow: 'Ready within 24 hours after bench test',
        isLocalPickup: true,
        pickupLocation: `${storeCity} Fulfillment Desk`,
        isActive: true,
      },
    ],
    productRules: [],
  };
}

function roundMoney(amount: number, currencyCode: string): number {
  if (currencyCode === 'KES') return Math.round(amount);
  return Math.round(amount * 100) / 100;
}

export function normalizeCountryCode(input?: string): string {
  const cleaned = (input || 'US').trim().toUpperCase();
  if (cleaned === 'UNITED STATES' || cleaned === 'USA') return 'US';
  if (cleaned === 'UNITED KINGDOM' || cleaned === 'UK') return 'GB';
  if (cleaned === 'KENYA') return 'KE';
  if (cleaned === 'CANADA') return 'CA';
  return cleaned.slice(0, 12) || 'US';
}

export function quoteShippingForCart(
  rawRules: ShippingRuleConfig | undefined,
  currency: CurrencyConfig,
  input: {
    countryCode?: string;
    region?: string;
    shippingMethodId?: string;
    subtotalAfterDiscountsDisplay: number;
    items: Array<{ sku: string; qty: number }>;
  },
  storeCity = 'Austin, TX'
): ShippingQuoteResult {
  const rules = rawRules && Array.isArray(rawRules.zones) && rawRules.zones.length > 0
    ? rawRules
    : createDefaultShippingRules(storeCity);

  const countryCode = normalizeCountryCode(input.countryCode);
  const region = (input.region || '').trim() || undefined;
  const rate = currency.exchangeRateFromUsd > 0 ? currency.exchangeRateFromUsd : 1;

  if (!rules.enabled) {
    const freeMethod: ShippingMethodQuote = {
      zoneId: 'standard',
      zoneName: 'Standard Shipping',
      methodId: 'standard',
      label: 'Standard Shipping (Free)',
      costDisplay: 0,
      costUsd: 0,
      isFree: true,
      isLocalPickup: false,
      estimatedDeliveryWindow: '3–5 business days',
    };
    return { allowed: true, countryCode, region, methods: [freeMethod], selectedMethod: freeMethod };
  }

  const restricted = new Set((rules.restrictedCountries || []).map((c) => normalizeCountryCode(c)));
  if (restricted.has(countryCode)) {
    return {
      allowed: false,
      restrictionReason: `Shipping is currently unavailable for ${countryCode}. Choose an eligible destination or contact support.`,
      countryCode,
      region,
      methods: [],
    };
  }

  const productRuleMap = new Map((rules.productRules || []).map((r) => [r.sku.toUpperCase(), r]));
  let pickupOnlyRequired = false;
  let extraFeeUsd = 0;
  let blocksFreeShipping = false;

  for (const item of input.items) {
    const rule = productRuleMap.get(item.sku.toUpperCase());
    if (!rule) continue;
    if (rule.pickupOnly) pickupOnlyRequired = true;
    if (rule.freeShippingEligible === false) blocksFreeShipping = true;
    if (typeof rule.extraFeeUsd === 'number' && rule.extraFeeUsd > 0) {
      extraFeeUsd += rule.extraFeeUsd * Math.max(1, item.qty);
    }
  }

  const subtotalUsd = input.subtotalAfterDiscountsDisplay / rate;
  const activeZones = rules.zones.filter((z) => z.isActive);

  // Match explicit country zones first, then wildcard delivery zones, plus active local pickup options
  const matchesZone = (zoneCountries: string[]) => {
    const normalized = zoneCountries.map((c) => normalizeCountryCode(c));
    return normalized.includes(countryCode) || normalized.includes('*');
  };

  const regionMatches = (zoneRegions?: string[]) => {
    if (!zoneRegions || zoneRegions.length === 0) return true;
    if (!region) return true;
    const target = region.toLowerCase();
    return zoneRegions.some((r) => r.trim().toLowerCase() === target);
  };

  const deliverySpecific = activeZones.filter(
    (z) =>
      !z.isLocalPickup &&
      z.countries.some((c) => normalizeCountryCode(c) === countryCode) &&
      regionMatches(z.regions)
  );
  const deliveryWildcard =
    deliverySpecific.length === 0
      ? activeZones.filter(
          (z) => !z.isLocalPickup && matchesZone(z.countries) && regionMatches(z.regions)
        )
      : [];
  const pickupZones = activeZones.filter(
    (z) => z.isLocalPickup && matchesZone(z.countries) && regionMatches(z.regions)
  );

  const candidateZones = pickupOnlyRequired
    ? pickupZones
    : [...deliverySpecific, ...deliveryWildcard, ...pickupZones];

  if (candidateZones.length === 0) {
    return {
      allowed: false,
      restrictionReason: pickupOnlyRequired
        ? 'One or more items in your bag are restricted to local pickup only.'
        : `No active shipping zone serves ${countryCode}${region ? ` (${region})` : ''}.`,
      countryCode,
      region,
      methods: [],
    };
  }

  const methods: ShippingMethodQuote[] = candidateZones.map((zone) => {
    if (zone.isLocalPickup) {
      return {
        zoneId: zone.id,
        zoneName: zone.name,
        methodId: zone.id,
        label: zone.name,
        costDisplay: 0,
        costUsd: 0,
        isFree: true,
        isLocalPickup: true,
        estimatedDeliveryWindow: zone.estimatedDeliveryWindow,
        pickupLocation: zone.pickupLocation || `${storeCity} Fulfillment Desk`,
      };
    }

    const thresholdUsd =
      typeof zone.freeShippingThresholdUsd === 'number' && zone.freeShippingThresholdUsd > 0
        ? zone.freeShippingThresholdUsd
        : undefined;
    const qualifiesFree =
      !blocksFreeShipping && thresholdUsd !== undefined && subtotalUsd >= thresholdUsd;
    const baseUsd = qualifiesFree ? 0 : Math.max(0, zone.flatRateUsd);
    const totalUsd = Math.round((baseUsd + extraFeeUsd) * 100) / 100;
    const costDisplay = roundMoney(totalUsd * rate, currency.code);
    const thresholdDisplay = thresholdUsd ? roundMoney(thresholdUsd * rate, currency.code) : undefined;
    const remainingDisplay =
      thresholdDisplay && !qualifiesFree && !blocksFreeShipping
        ? roundMoney(Math.max(0, thresholdDisplay - input.subtotalAfterDiscountsDisplay), currency.code)
        : undefined;

    return {
      zoneId: zone.id,
      zoneName: zone.name,
      methodId: zone.id,
      label: costDisplay === 0 ? `${zone.name} (Free)` : zone.name,
      costDisplay,
      costUsd: totalUsd,
      isFree: costDisplay === 0,
      isLocalPickup: false,
      freeShippingThresholdDisplay: thresholdDisplay,
      amountToFreeShippingDisplay: remainingDisplay,
      estimatedDeliveryWindow: zone.estimatedDeliveryWindow,
    };
  });

  const requestedId = (input.shippingMethodId || '').trim();
  const selectedMethod =
    methods.find((m) => m.methodId === requestedId) ||
    methods.find((m) => m.zoneId === rules.defaultZoneId) ||
    methods[0];

  return {
    allowed: true,
    countryCode,
    region,
    methods,
    selectedMethod,
  };
}

export function validateShippingRulesInput(input: Partial<ShippingRuleConfig>): ShippingRuleConfig {
  const zones = Array.isArray(input.zones)
    ? input.zones
        .filter((z) => z && typeof z.id === 'string' && typeof z.name === 'string')
        .map((z) => ({
          id: z.id.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-'),
          name: z.name.trim().slice(0, 80),
          countries: Array.isArray(z.countries) && z.countries.length > 0
            ? z.countries.map((c) => normalizeCountryCode(String(c)))
            : ['*'],
          regions: Array.isArray(z.regions)
            ? z.regions.map((r) => String(r).trim()).filter(Boolean)
            : undefined,
          flatRateUsd: Math.max(0, Number(z.flatRateUsd) || 0),
          freeShippingThresholdUsd:
            typeof z.freeShippingThresholdUsd === 'number' && z.freeShippingThresholdUsd > 0
              ? z.freeShippingThresholdUsd
              : undefined,
          estimatedDeliveryWindow: String(z.estimatedDeliveryWindow || '3–5 business days').trim().slice(0, 100),
          isLocalPickup: Boolean(z.isLocalPickup),
          pickupLocation: z.pickupLocation ? String(z.pickupLocation).trim().slice(0, 120) : undefined,
          isActive: z.isActive !== false,
        }))
    : [];

  const productRules = Array.isArray(input.productRules)
    ? input.productRules
        .filter((r) => r && typeof r.sku === 'string' && r.sku.trim().length > 0)
        .map((r) => ({
          sku: r.sku.trim().toUpperCase(),
          extraFeeUsd: typeof r.extraFeeUsd === 'number' && r.extraFeeUsd >= 0 ? r.extraFeeUsd : undefined,
          freeShippingEligible:
            typeof r.freeShippingEligible === 'boolean' ? r.freeShippingEligible : undefined,
          pickupOnly: Boolean(r.pickupOnly),
          note: r.note ? String(r.note).trim().slice(0, 160) : undefined,
        }))
    : [];

  return {
    enabled: input.enabled !== false,
    restrictedCountries: Array.isArray(input.restrictedCountries)
      ? Array.from(new Set(input.restrictedCountries.map((c) => normalizeCountryCode(String(c))).filter(Boolean)))
      : [],
    defaultZoneId: (input.defaultZoneId || zones[0]?.id || 'us-domestic').trim(),
    reservationTtlMinutes: Math.max(
      5,
      Math.min(120, Math.round(Number(input.reservationTtlMinutes) || 15))
    ),
    zones: zones.length > 0 ? zones : createDefaultShippingRules().zones,
    productRules,
  };
}
