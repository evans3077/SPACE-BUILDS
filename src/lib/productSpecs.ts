import type { Product } from '../types';

export interface SpecRow {
  label: string;
  value: string;
  mono?: boolean;
}

export interface SpecSectionGroup {
  id: string;
  title: string;
  summary: string;
  rows: SpecRow[];
}

export interface TechnicalBreakdown {
  highlights: SpecRow[];
  groups: SpecSectionGroup[];
  totalSpecCount: number;
}

const SWAP_GROUP_LABELS: Record<string, string> = {
  workstation_desktop: 'Desktop Workstation Tower',
  developer_laptop: 'Developer & Mobile Workstation Laptop',
  office_laptop: 'Business & Productivity Ultrabook',
  gaming_system: 'High-FPS Gaming System',
  creator_system: 'Creator & Studio System',
  ai_gpu: 'Discrete Workstation / AI GPU',
  nvme_storage: 'PCIe NVMe Solid-State Storage',
  ddr5_kit: 'Desktop DDR5 Memory Kit',
  monitor_display: 'Primary or Multi-Screen Display',
  monitor_arm: 'Articulated VESA Monitor Mount',
  keyboard_input: 'Keyboard Input Deck',
  mouse_input: 'Precision Mouse / Pointer',
  drawing_tablet: 'Creative Pen Display / Tablet',
  creator_webcam: 'Studio / Streaming Camera',
  creator_mic: 'Broadcast / Podcast Microphone',
  headset_audio: 'Studio / Gaming Audio Headset',
  creator_light: 'Bi-Color Studio Key Light',
  dock_hub: 'Thunderbolt / USB-C Docking Station',
  ups_power: 'Pure Sine Wave Battery Backup (UPS)',
  laptop_bag: 'Protective Laptop Sleeve / Bag',
  stylus_pen: 'Battery-Free Active Stylus',
  mobile_phone: 'Flagship 5G Smartphone',
  mobile_tablet: 'AMOLED Productivity Tablet',
  mobile_watch: 'Smartwatch & Wearable Companion',
  mobile_case: 'MagSafe Protection & Glass Kit',
  mobile_power_audio: 'Wireless ANC Audio & Fast Charging',
};

function cleanToken(token: string): string {
  return token.replace(/\s+/g, ' ').trim();
}

function stitchBrokenNumericTokens(tokens: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const cur = cleanToken(tokens[i]);
    const next = i + 1 < tokens.length ? cleanToken(tokens[i + 1]) : '';
    if (next && /(?:^|[\s(])\d{1,3}$/.test(cur) && /^\d{3}(\b|[^0-9])/.test(next)) {
      out.push(`${cur},${next}`);
      i += 1;
    } else if (cur) {
      out.push(cur);
    }
  }
  return out;
}

function normalizeWordTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9.+-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && w !== 'pd' && w !== 'and');
}

function areEquivalentTokens(a: string, b: string): boolean {
  const normA = a.toLowerCase().replace(/[^a-z0-9]/g, '');
  const normB = b.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!normA || !normB) return false;
  if (normA === normB || normA.includes(normB) || normB.includes(normA)) return true;

  const wordsA = normalizeWordTokens(a);
  const wordsB = normalizeWordTokens(b);
  if (wordsA.length === 0 || wordsB.length === 0) return false;

  const smaller = wordsA.length <= wordsB.length ? wordsA : wordsB;
  const largerSet = new Set(wordsA.length <= wordsB.length ? wordsB : wordsA);
  // Collapse same wattage charging phrases (e.g. "98W PD Single-Cable Charging" vs "98W Host Charging")
  const wattA = a.match(/\b(\d+w)\b/i)?.[1]?.toLowerCase();
  const wattB = b.match(/\b(\d+w)\b/i)?.[1]?.toLowerCase();
  if (wattA && wattA === wattB && /charg|pd/i.test(a) && /charg|pd/i.test(b)) return true;

  // Collapse word-reordered subsets like "RTX 4090 24GB" vs "24GB GDDR6X RTX 4090"
  return smaller.length >= 2 && smaller.every((word) => largerSet.has(word));
}

function extractParentheticalTokens(name: string): string[] {
  const matches = Array.from(name.matchAll(/\(([^)]+)\)/g));
  const tokens: string[] = [];
  for (const match of matches) {
    const inner = match[1];
    if (!inner) continue;
    for (const part of inner.split(/,(?!\d{3}\b)/)) {
      const cleaned = cleanToken(part);
      if (cleaned) tokens.push(cleaned);
    }
  }
  return tokens;
}

function mergeSpecTokens(product: Product): string[] {
  const repairedKeySpecs = stitchBrokenNumericTokens(product.keySpecs);
  const raw = [...repairedKeySpecs, ...extractParentheticalTokens(product.name)];
  const result: string[] = [];

  for (const candidate of raw) {
    const cleaned = cleanToken(candidate);
    if (!cleaned) continue;

    const existingIdx = result.findIndex((existing) => areEquivalentTokens(existing, cleaned));
    if (existingIdx >= 0) {
      if (cleaned.length > result[existingIdx].length) {
        result[existingIdx] = cleaned;
      }
      continue;
    }

    result.push(cleaned);
  }

  return result;
}

function isMonoSpecValue(value: string): boolean {
  return (
    /\d/.test(value) &&
    /(\d+(GB|TB|MB|Hz|KHz|W|VA|ms|nit|MT\/s|RPM|DPI|p\b|x\d+)|PCIe|DDR|GDDR|NVMe|USB|QHD|UHD|FHD|\b4K\b|\b8K\b|CRI\s*\d+)/i.test(
      value
    )
  );
}

function inferTokenLabel(
  token: string,
  swapGroup: string
): { label: string; domain: 'compute' | 'memory' | 'display' | 'io' } {
  const lower = token.toLowerCase();

  // Compute / Silicon / Core engines (evaluated before display so 44K sensor or 4KHz polling stay in compute)
  if (
    /sensor|hero\s*2|darkfield|magspeed|\bdpi\b|polling|hall-effect|rapid trigger|actuation|hot-swappable|qmk\/via|programmable knob|scissor keys|pressure(\s+sensitivity)?\s+level|tilt recognition|stylus|\bs pen\b|pro pen/i.test(
      lower
    )
  ) {
    if (/hot-swappable|qmk\/via|scissor keys|switch|hall-effect|actuation/i.test(lower)) {
      return { label: 'Switch, PCB & Key Architecture', domain: 'compute' };
    }
    return { label: 'Sensor, Tracking & Precision Input', domain: 'compute' };
  }

  if (/\bgddr\d\w*\b/i.test(lower) && !/rtx|geforce|radeon|core/i.test(lower)) {
    return { label: 'Graphics Memory (VRAM)', domain: 'compute' };
  }

  if (/rtx\s*\d+|gtx\s*\d+|radeon|geforce|arc\s*gpu/i.test(lower)) {
    return { label: 'Discrete Graphics (GPU)', domain: 'compute' };
  }

  if (
    /core\s*i\d|core\s*ultra|m4\s*pro|a18\s*pro|snapdragon|\bryzen\b|\bsilicon\b/i.test(
      lower
    )
  ) {
    return { label: 'Processor / Silicon', domain: 'compute' };
  }

  if (/\bnpu\b|cuda|tensor|ada lovelace/i.test(lower)) {
    return { label: 'AI & Compute Cores', domain: 'compute' };
  }

  if (/driver|anc\b|noise cancellation|spatial audio|\bxlr\b|voice isolation|microphone|boom mic|\bdts\b|mute panel/i.test(lower)) {
    if (/\bxlr\b|usb-c\s*(and|&)?\s*xlr|outputs?/i.test(lower)) {
      return { label: 'Audio Interface & Signal Output', domain: 'io' };
    }
    return { label: 'Acoustic & Capture Architecture', domain: 'compute' };
  }

  // Memory & Storage (strict word boundaries so "Osram" never matches "ram")
  if (/\b(ddr\d|lpddr\w*|unified\s*(ram|memory)|ram|xmp|cl\d+)\b|mt\/s|\bmhz\b|voltage regulation/i.test(lower)) {
    return { label: 'System Memory (RAM)', domain: 'memory' };
  }

  if (/\b(nvme|ssd|pcie)\b|sequential|v-nand|mlc|\bcapacity\b|\b\d+tb\b|\b512gb\b|\b256gb\b/i.test(lower) && !/rtx|gddr/i.test(lower)) {
    return { label: 'Storage & Bus Architecture', domain: 'memory' };
  }

  // Power, Docks & Connectivity (evaluated before display so Dual 4K60 dock outputs stay in Connectivity)
  if (/dual 4k/i.test(lower)) {
    return { label: 'External Display Support', domain: 'io' };
  }
  if (/thunderbolt|usb-c|\d+w\s*pd|upstream laptop|host charging|port array|connectivity ports|\bports\b|nema|outlets?|pure sine|\bavr\b|gbe|lan|\bkvm\b|hdmi|sd 4\.0|dock/i.test(lower)) {
    return { label: 'Connectivity & Power Delivery', domain: 'io' };
  }

  // Display / Optics / Studio Illumination
  if (
    /\b(oled|qd-oled|ips|ips black|xdr|uhd|qhd|qhd\+|wqhd|uwqhd|wquxga|wuxga|fhd|fhd\+|4k|1080p|2\.8k)\b|retina|anti-glare|pantone|dci-p3|srgb|delta\s*e|displayhdr|curved|1800r|\bnit\b|3000:1|infinityedge|gtg|\d+hz\s*refresh|\d+hz\b/i.test(
      lower
    ) &&
    !/polling/i.test(lower)
  ) {
    if (/refresh|\d+hz\b|gtg|\d\.\d+ms/i.test(lower) && !/inch|"|oled|ips|uwqhd|qhd|4k/i.test(lower)) {
      return { label: 'Refresh & Response Rate', domain: 'display' };
    }
    if (/pantone|delta\s*e/i.test(lower) && !/inch|"|oled|ips/i.test(lower)) {
      return { label: 'Factory Color Calibration', domain: 'display' };
    }
    if (/dci-p3|srgb/i.test(lower) && !/inch|"|oled|ips/i.test(lower)) {
      return { label: 'Color Gamut', domain: 'display' };
    }
    if (/displayhdr|\bnit\b|3000:1/i.test(lower) && !/inch|"|oled|ips/i.test(lower)) {
      return { label: 'Brightness & HDR', domain: 'display' };
    }
    return { label: 'Display Panel Architecture', domain: 'display' };
  }

  if (/camera|telephoto|200mp|proraw|rightlight|\bfov\b|lumens|\bcri\b|bi-color|osram|\b(30fps|60fps)\b/i.test(lower)) {
    return { label: 'Optics & Studio Lighting', domain: 'display' };
  }

  // Wireless, Battery, Chassis & Protection
  if (/battery|\b\d+h\b|\d+-hour|bluetooth|lightspeed|wifi|wi-fi|\b5g\b|\blte\b|cellular|flow switch|multi-host|dongle|battery-free|65w adapter|charging/i.test(lower)) {
    return { label: 'Wireless & Power Architecture', domain: 'io' };
  }

  if (/chassis|\bcnc\b|aluminum|titanium|cordura|magsafe|tempered glass|vesa|clamp|kickstand|lift|\blbs\b|rotation|water-resistant|ip68|\bisv\b|cooling|braided|fold-out|thread|case \+ nibs|microfiber|fit|14–16-inch|tool-free|cornerarmor/i.test(lower)) {
    return { label: 'Chassis, Mounting & Protection', domain: 'io' };
  }

  if (swapGroup.includes('monitor') || swapGroup === 'drawing_tablet') {
    return { label: 'Panel & Mechanical Detail', domain: 'display' };
  }

  return { label: 'Verified Hardware Feature', domain: 'io' };
}

function deduplicateRowLabels(rows: SpecRow[]): SpecRow[] {
  const counts = new Map<string, number>();
  return rows.map((row) => {
    const current = counts.get(row.label) ?? 0;
    counts.set(row.label, current + 1);
    if (current === 0) return row;
    return {
      ...row,
      label: `${row.label} (${current + 1})`,
    };
  });
}

function getGroupTitles(swapGroup: string): {
  compute: string;
  memory: string;
  display: string;
  io: string;
} {
  if (
    swapGroup === 'workstation_desktop' ||
    swapGroup === 'developer_laptop' ||
    swapGroup === 'office_laptop' ||
    swapGroup === 'gaming_system' ||
    swapGroup === 'creator_system'
  ) {
    return {
      compute: 'Processor & Graphics Architecture',
      memory: 'Memory & Solid-State Storage',
      display: 'Integrated Display & Visual Pipeline',
      io: 'Chassis, Expansion & Connectivity',
    };
  }

  if (swapGroup === 'ai_gpu' || swapGroup === 'nvme_storage' || swapGroup === 'ddr5_kit') {
    return {
      compute: 'Silicon & Bus Architecture',
      memory: 'Capacity, Bandwidth & Timing',
      display: 'Optical & Display Output Support',
      io: 'Cooling, Form Factor & Slot Specs',
    };
  }

  if (swapGroup === 'monitor_display' || swapGroup === 'monitor_arm') {
    return {
      compute: 'Motion & Calibration Engine',
      memory: 'Internal Signal Processing',
      display: 'Panel, Color & Optical Performance',
      io: 'Ports, Power Delivery & VESA Mounting',
    };
  }

  if (
    swapGroup === 'keyboard_input' ||
    swapGroup === 'mouse_input' ||
    swapGroup === 'drawing_tablet' ||
    swapGroup === 'stylus_pen' ||
    swapGroup === 'creator_webcam' ||
    swapGroup === 'creator_mic' ||
    swapGroup === 'headset_audio' ||
    swapGroup === 'creator_light'
  ) {
    return {
      compute: 'Core Sensor, Switch & Transducer Specs',
      memory: 'Onboard Profiles & Capture Fidelity',
      display: 'Optics, Surface & Illumination',
      io: 'Connectivity, Power & Ergonomic Build',
    };
  }

  return {
    compute: 'Core Engine & Power Architecture',
    memory: 'Storage, Ports & Bandwidth',
    display: 'Display & Camera Specifications',
    io: 'Connectivity, Protection & Physical Build',
  };
}

export function buildTechnicalSpecBreakdown(product: Product): TechnicalBreakdown {
  const tokens = mergeSpecTokens(product);
  const titles = getGroupTitles(product.swapGroup);

  const buckets: Record<'compute' | 'memory' | 'display' | 'io', SpecRow[]> = {
    compute: [],
    memory: [],
    display: [],
    io: [],
  };

  for (const token of tokens) {
    const classified = inferTokenLabel(token, product.swapGroup);
    buckets[classified.domain].push({
      label: classified.label,
      value: token,
      mono: isMonoSpecValue(token),
    });
  }

  const slotLabel = SWAP_GROUP_LABELS[product.swapGroup] ?? product.subcategory;

  const groups: SpecSectionGroup[] = [];

  if (buckets.compute.length > 0) {
    const rows = deduplicateRowLabels(buckets.compute);
    groups.push({
      id: 'compute',
      title: titles.compute,
      summary: rows.map((r) => r.value).slice(0, 2).join(' · '),
      rows,
    });
  }

  if (buckets.memory.length > 0) {
    const rows = deduplicateRowLabels(buckets.memory);
    groups.push({
      id: 'memory',
      title: titles.memory,
      summary: rows.map((r) => r.value).slice(0, 2).join(' · '),
      rows,
    });
  }

  if (buckets.display.length > 0) {
    const rows = deduplicateRowLabels(buckets.display);
    groups.push({
      id: 'display',
      title: titles.display,
      summary: rows.map((r) => r.value).slice(0, 2).join(' · '),
      rows,
    });
  }

  if (buckets.io.length > 0) {
    const rows = deduplicateRowLabels(buckets.io);
    groups.push({
      id: 'io',
      title: titles.io,
      summary: rows.map((r) => r.value).slice(0, 2).join(' · '),
      rows,
    });
  }

  const ecosystemRows: SpecRow[] = [
    { label: 'Manufacturer / Brand', value: product.brand },
    { label: 'Catalog SKU', value: product.sku, mono: true },
    { label: 'Primary Category', value: `${product.category} — ${product.subcategory}` },
    { label: 'Configurator Slot Class', value: `${slotLabel} (${product.swapGroup})` },
    {
      label: 'Compatible Custom Builds',
      value: product.builds.length > 0 ? product.builds.join(', ') : 'Standalone Accessory / Universal',
    },
    {
      label: 'Availability & Fulfillment',
      value:
        product.stockQty > 0
          ? `${product.stockQty} units in stock — ships ready for integration`
          : 'Currently on backorder — lead time confirmed at checkout',
      mono: product.stockQty > 0,
    },
    {
      label: 'Verified Companion Add-Ons',
      value:
        product.relatedAddOnSkus.length > 0
          ? `${product.relatedAddOnSkus.length} curated compatible add-on SKU${product.relatedAddOnSkus.length === 1 ? '' : 's'}`
          : 'Compatible across standard workspace ports',
      mono: product.relatedAddOnSkus.length > 0,
    },
  ];

  groups.push({
    id: 'ecosystem',
    title: 'Build Integration, Compatibility & SKU Metadata',
    summary: `${product.brand} · ${product.sku} · ${product.stockQty > 0 ? `${product.stockQty} in stock` : 'Backorder'}`,
    rows: ecosystemRows,
  });

  const rawHighlights: SpecRow[] = [];
  for (const domain of ['compute', 'memory', 'display', 'io'] as const) {
    if (buckets[domain].length > 0 && rawHighlights.length < 4) {
      rawHighlights.push(buckets[domain][0]);
    }
  }
  for (const token of tokens) {
    if (rawHighlights.length >= 4) break;
    if (!rawHighlights.some((h) => h.value === token)) {
      const classified = inferTokenLabel(token, product.swapGroup);
      rawHighlights.push({
        label: classified.label,
        value: token,
        mono: isMonoSpecValue(token),
      });
    }
  }

  const totalSpecCount = groups.reduce((acc, g) => acc + g.rows.length, 0);

  return {
    highlights: deduplicateRowLabels(rawHighlights),
    groups,
    totalSpecCount,
  };
}
