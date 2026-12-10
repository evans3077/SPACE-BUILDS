export type PersonaIconKey =
  | 'brain-circuit'
  | 'terminal'
  | 'briefcase'
  | 'gamepad'
  | 'palette'
  | 'video'
  | 'smartphone';

export interface PersonaCommunityProof {
  quote: string;
  authorInitials: string;
  authorRole: string;
}

export interface PersonaProfileMeta {
  slug: string;
  whoItIsFor: string;
  tabTagline: string;
  outcomeBullets: string[];
  curatedRationale: string;
  accentColor: string;
  iconKey: PersonaIconKey;
  popularityCue: string;
  communityProof: PersonaCommunityProof;
  shipWindow: string;
  warrantyLabel: string;
  returnSummary: string;
}

export interface PersonaSurfaceStyle {
  accentColor: string;
  inkColor: string;
  tintBg: string;
  borderTint: string;
  glowBg: string;
}

export interface SlotEducationNote {
  title: string;
  summary: string;
}

export const STOREFRONT_TRUST_STANDARD = {
  shipWindow: 'Ships bench-tested in 2–4 business days',
  warrantyLabel: '3-Year Hardware & Assembly Warranty',
  returnSummary: '30-Day Returns · Free DOA Replacement',
  nextSteps: [
    '1. Bench Assembly & Burn-In Diagnostics',
    '2. Priority Insured Courier Dispatch',
    '3. Live Milestone & Courier Tracking',
  ],
} as const;

const PERSONA_MAP: Record<string, PersonaProfileMeta> = {
  'ai-workforce': {
    slug: 'ai-workforce',
    whoItIsFor:
      'Built for AI engineers, indie labs & teams running local LLMs, RAG pipelines, and LoRA fine-tuning without cloud rate limits.',
    tabTagline: '24GB+ Local LLMs',
    outcomeBullets: [
      'Hold 14B–70B models inside 24GB+ VRAM for fast private inference',
      'Stream 40GB–150GB checkpoints cleanly on 4TB PCIe Gen4 NVMe',
      'Protect overnight fine-tuning runs with pure sine-wave UPS backup',
    ],
    curatedRationale:
      'Local AI breaks first on VRAM capacity and disk bandwidth—not CPU clock speed. Every default slot prioritizes 24GB GPU memory, 64GB–128GB DDR5 headroom, sustained Gen4 scratch throughput, and surge/brownout protection.',
    accentColor: '#38BDF8',
    iconKey: 'brain-circuit',
    popularityCue: 'Popular Configuration · Local LLM & RAG Lab Favorite',
    communityProof: {
      quote:
        'Swapping to dual 24GB GPUs with the 1500VA sine UPS gave our engineering pod predictable 70B eval throughput overnight.',
      authorInitials: 'M.K.',
      authorRole: 'Applied ML Infrastructure Lead',
    },
    shipWindow: STOREFRONT_TRUST_STANDARD.shipWindow,
    warrantyLabel: STOREFRONT_TRUST_STANDARD.warrantyLabel,
    returnSummary: STOREFRONT_TRUST_STANDARD.returnSummary,
  },
  'developers-dream': {
    slug: 'developers-dream',
    whoItIsFor:
      'Built for full-stack software engineers running heavy Docker containers, local databases, and parallel IDE builds.',
    tabTagline: '64GB · Multi-Screen',
    outcomeBullets: [
      'Compile large monorepos and Docker stacks cleanly in 64GB DDR5',
      'Dock one 98W Thunderbolt 4 cable into curved ultrawide or triple displays',
      'Type all day on hot-swap mechanical switches and precision scrolling',
    ],
    curatedRationale:
      'Context switching kills engineering flow. We anchored this setup around 64GB RAM so containers never swap to disk, paired with single-cable 98W Thunderbolt docking and effortless monitor expansion up to ×4 displays.',
    accentColor: '#818CF8',
    iconKey: 'terminal',
    popularityCue: 'Top Full-Stack Pick · Single-Cable Multi-Screen Stack',
    communityProof: {
      quote:
        'One Thunderbolt cord drives our 34" ultrawide plus a vertical logs display while Docker Compose stays silent under load.',
      authorInitials: 'D.O.',
      authorRole: 'Staff Platform Engineer',
    },
    shipWindow: STOREFRONT_TRUST_STANDARD.shipWindow,
    warrantyLabel: STOREFRONT_TRUST_STANDARD.warrantyLabel,
    returnSummary: STOREFRONT_TRUST_STANDARD.returnSummary,
  },
  'home-office-setup': {
    slug: 'home-office-setup',
    whoItIsFor:
      'Built for remote executives, analysts & consultants seeking dependable daily speed and comfortable all-day ergonomics.',
    tabTagline: 'Ergonomic Daily Stack',
    outcomeBullets: [
      'Right-sized 16GB ultrabook speed without paying for overkill GPUs',
      'Double screen focus cleanly with a crisp 24" ergonomic IPS extension display',
      'Sound studio-clear on video calls with a whisper keyboard & ANC headset',
    ],
    curatedRationale:
      'Most home-office bundles upsell bulky gaming parts you never use. Every component here balances fast wake-from-sleep reliability, uncluttered single-hub USB-C desk cabling, and call-ready acoustics.',
    accentColor: '#2DD4BF',
    iconKey: 'briefcase',
    popularityCue: 'Proven Remote Standard · Zero-Clutter Executive Desk',
    communityProof: {
      quote:
        'Replacing mismatched cables with one clean USB-C display hub and quiet ANC boom headset made 6-hour client days effortless.',
      authorInitials: 'R.N.',
      authorRole: 'Managing Principal Consultant',
    },
    shipWindow: STOREFRONT_TRUST_STANDARD.shipWindow,
    warrantyLabel: STOREFRONT_TRUST_STANDARD.warrantyLabel,
    returnSummary: STOREFRONT_TRUST_STANDARD.returnSummary,
  },
  'gamer-setup': {
    slug: 'gamer-setup',
    whoItIsFor:
      'Built for competitive FPS players and AAA enthusiasts demanding locked 240Hz clarity and zero input bottlenecks.',
    tabTagline: '240Hz · RTX 4080S',
    outcomeBullets: [
      'Push high-refresh 1440p/4K frame rates on RTX 4080 Super & X3D silicon',
      'See every micro-peek cleanly on a 27" QHD 240Hz 1ms low-blur panel',
      'Actuate faster with rapid-trigger Hall-effect keys and a 54g esports mouse',
    ],
    curatedRationale:
      'A fast GPU is wasted on a slow 60Hz display or mushy input chain. This stack matches high-TGP rendering with true 240Hz motion clarity, sub-millisecond rapid-trigger switches, and a featherweight wireless sensor.',
    accentColor: '#F43F5E',
    iconKey: 'gamepad',
    popularityCue: 'Competitive Balanced · Matched 240Hz Input-to-Display Chain',
    communityProof: {
      quote:
        'Keeping every part aligned around 240Hz QHD and rapid-trigger switches eliminated guesswork—and the 10% full-stack discount beat piecing it out.',
      authorInitials: 'T.W.',
      authorRole: 'Competitive FPS Captain',
    },
    shipWindow: STOREFRONT_TRUST_STANDARD.shipWindow,
    warrantyLabel: STOREFRONT_TRUST_STANDARD.warrantyLabel,
    returnSummary: STOREFRONT_TRUST_STANDARD.returnSummary,
  },
  'graphic-designer': {
    slug: 'graphic-designer',
    whoItIsFor:
      'Built for brand designers, illustrators & print studios where factory-calibrated color accuracy is non-negotiable.',
    tabTagline: 'Delta E < 2 · 4K',
    outcomeBullets: [
      'Trust print & UI hues on Delta E < 2 displays covering 99% Adobe RGB',
      'Scale cleanly from 1 to ×2 or ×3 matched 4K panels on articulated arms',
      'Draw directly with zero-parallax accuracy on a 16" laminated pen display',
    ],
    curatedRationale:
      'Color shifts between your monitor, pen tablet, and press proof cost days of rework. Every slot pairs wide-gamut Delta E < 2 glass with 64GB creative memory for massive PSD, vector, and InDesign canvases.',
    accentColor: '#F59E0B',
    iconKey: 'palette',
    popularityCue: 'Studio Calibrated · Factory Delta E < 2 Proofing Stack',
    communityProof: {
      quote:
        'Ordering dual calibrated 4K displays alongside the laminated pen tablet in one bundle saved us a full week of color-profile calibration.',
      authorInitials: 'S.L.',
      authorRole: 'Creative Director, Brand Studio',
    },
    shipWindow: STOREFRONT_TRUST_STANDARD.shipWindow,
    warrantyLabel: STOREFRONT_TRUST_STANDARD.warrantyLabel,
    returnSummary: STOREFRONT_TRUST_STANDARD.returnSummary,
  },
  'content-creator': {
    slug: 'content-creator',
    whoItIsFor:
      'Built for YouTube filmmakers, podcasters & live streamers needing broadcast voice clarity and real-time 4K editing.',
    tabTagline: '4K60 · XLR · CRI 96+',
    outcomeBullets: [
      'Scrub multi-cam 4K timelines smoothly with 64GB RAM and 4TB scratch NVMe',
      'Capture crisp 4K 60fps HDR video lit by CRI 96+ bi-color studio diffusion',
      'Deliver rich broadcast vocal warmth on dual XLR/USB dynamic audio',
    ],
    curatedRationale:
      'Viewers forgive lower resolution before bad audio or harsh lighting. We paired hardware-accelerated 4K rendering and 4TB high-speed scratch storage with a full broadcast audio/key-light chain out of the box.',
    accentColor: '#A855F7',
    iconKey: 'video',
    popularityCue: 'Turnkey Studio · 4K60 Timeline + Broadcast Audio Kit',
    communityProof: {
      quote:
        'Having the dynamic XLR mic, 4K60 camera, and dual key lights pre-matched to my edit workstation meant we recorded on day two.',
      authorInitials: 'J.A.',
      authorRole: 'Senior Video Producer',
    },
    shipWindow: STOREFRONT_TRUST_STANDARD.shipWindow,
    warrantyLabel: STOREFRONT_TRUST_STANDARD.warrantyLabel,
    returnSummary: STOREFRONT_TRUST_STANDARD.returnSummary,
  },
  'mobile-ecosystem': {
    slug: 'mobile-ecosystem',
    whoItIsFor:
      'Built for professionals extending their workstation workflow into an integrated 5G phone, tablet, wearable, and GaN power kit.',
    tabTagline: '5G · Watch · Tablet',
    outcomeBullets: [
      'Protect your flagship phone day-one with fitted case & tempered glass',
      'Pair seamless notifications, calls, and notes across watch and 11" tablet',
      'Top up phone, tablet, and earbuds simultaneously from one 65W GaN hub',
    ],
    curatedRationale:
      'Most buyers order a phone first and scramble for compatible cases, chargers, and audio later. Bundling the complete companion ecosystem unlocks tiered bundle savings across all five daily carry slots.',
    accentColor: '#0EA5E9',
    iconKey: 'smartphone',
    popularityCue: 'Companion Ecosystem · Unified 5-Slot Daily Carry Bundle',
    communityProof: {
      quote:
        'Bundling the tablet, watch, fitted armor case, and 65W GaN charger beside my main desk order unlocked 10% off the entire carry kit.',
      authorInitials: 'K.M.',
      authorRole: 'Product Operations Lead',
    },
    shipWindow: STOREFRONT_TRUST_STANDARD.shipWindow,
    warrantyLabel: STOREFRONT_TRUST_STANDARD.warrantyLabel,
    returnSummary: STOREFRONT_TRUST_STANDARD.returnSummary,
  },
};

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return [2, 132, 199];
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function getPersonaSurfaceStyle(slug: string, fallbackName?: string): PersonaSurfaceStyle {
  const meta = getPersonaProfile(slug, fallbackName);
  const [r, g, b] = hexToRgbTuple(meta.accentColor);
  return {
    accentColor: meta.accentColor,
    inkColor: `color-mix(in srgb, ${meta.accentColor} 62%, var(--text-primary))`,
    tintBg: `rgba(${r}, ${g}, ${b}, 0.11)`,
    borderTint: `rgba(${r}, ${g}, ${b}, 0.36)`,
    glowBg: `rgba(${r}, ${g}, ${b}, 0.16)`,
  };
}

export function getPersonaProfile(slug: string, fallbackName?: string): PersonaProfileMeta {
  const cleanSlug = slug.trim().toLowerCase();
  if (PERSONA_MAP[cleanSlug]) {
    return PERSONA_MAP[cleanSlug];
  }
  const label = fallbackName?.trim() || 'Custom Workstation';
  return {
    slug: cleanSlug || 'custom-build',
    whoItIsFor: `Built for professionals configuring a tailored ${label} hardware stack with guaranteed part compatibility.`,
    tabTagline: 'Modular Stack',
    outcomeBullets: [
      'Strict category-locked slot compatibility across every component',
      'Transparent tiered bundle savings that scale as your stack completes',
      'Bench-tested assembly backed by a 3-year hardware warranty',
    ],
    curatedRationale:
      'Each component slot in this build is pre-vetted to pair cleanly together and unlock progressive bundle discounts up to 100% stack completion.',
    accentColor: '#0284C7',
    iconKey: 'terminal',
    popularityCue: 'Verified Custom Build · Guaranteed Slot Compatibility',
    communityProof: {
      quote:
        'Category-locked swaps and clear tiered bundle pricing made it simple to tailor every component without compatibility headaches.',
      authorInitials: 'S.B.',
      authorRole: 'Verified Workstation Buyer',
    },
    shipWindow: STOREFRONT_TRUST_STANDARD.shipWindow,
    warrantyLabel: STOREFRONT_TRUST_STANDARD.warrantyLabel,
    returnSummary: STOREFRONT_TRUST_STANDARD.returnSummary,
  };
}

export function getSlotRecommendation(
  buildSlug: string,
  swapGroup: string,
  roleLabel: string
): string | null {
  const slug = buildSlug.toLowerCase();
  const group = swapGroup.toLowerCase();
  const role = roleLabel.toLowerCase();

  if (slug === 'ai-workforce') {
    if (group === 'ups_power' || role.includes('ups')) {
      return 'Most AI builders keep the 1500VA pure sine-wave UPS enabled to safeguard multi-hour training runs.';
    }
    if (group === 'ai_gpu' || role.includes('gpu')) {
      return 'Adding a 2nd 24GB GPU unlocks larger 70B quantized model loading across dual slots.';
    }
    if (group === 'nvme_storage') {
      return '4TB Gen4 NVMe speeds keep active weights and datasets hot without SATA bottlenecks.';
    }
  }

  if (slug === 'developers-dream') {
    if (group === 'monitor_display') {
      return 'Tip: Switch between the 34" curved ultrawide or stack ×2–×3 27" 4K panels for dedicated logs & docs.';
    }
    if (group === 'dock_hub') {
      return '98W Thunderbolt 4 docking drives dual displays, wired 2.5GbE, and laptop charging on one cable.';
    }
  }

  if (slug === 'graphic-designer') {
    if (group === 'monitor_display') {
      return 'Many studio buyers add ×2 or ×3 calibrated displays here—extra screens count toward full-stack savings.';
    }
    if (group === 'drawing_tablet') {
      return 'Laminated pen glass eliminates cursor parallax during fine vector masking and retouching.';
    }
  }

  if (slug === 'gamer-setup') {
    if (group === 'monitor_display') {
      return 'Pair high-FPS RTX rendering with 240Hz refresh—or add a secondary 27" monitor for Discord & telemetry.';
    }
    if (group === 'keyboard_input') {
      return 'Hall-effect magnetic switches let you tune rapid-trigger actuation down to 0.1mm.';
    }
  }

  if (slug === 'content-creator') {
    if (group === 'creator_mic') {
      return 'XLR + USB dual output lets you start via USB-C today and scale to studio interfaces later.';
    }
    if (group === 'creator_light') {
      return 'Adding ×2 bi-color lights creates a clean key + fill studio triangle for skin tones.';
    }
  }

  if (slug === 'home-office-setup') {
    if (group === 'monitor_display') {
      return 'An external IPS display lifts posture to eye level and doubles spreadsheet & document visibility.';
    }
    if (group === 'headset_audio') {
      return 'Active noise-canceling booms cut room echo cleanly on client video calls.';
    }
  }

  if (slug === 'mobile-ecosystem' && group === 'mobile_case') {
    return 'Including case + glass in the bundle protects resale value from day one and boosts tier progress.';
  }

  return null;
}

export function getSlotEducationNote(
  buildSlug: string,
  swapGroup: string,
  roleLabel: string
): SlotEducationNote | null {
  const slug = buildSlug.toLowerCase();
  const group = swapGroup.toLowerCase();
  const role = roleLabel.toLowerCase();

  if (group === 'ai_gpu' || role.includes('gpu')) {
    return {
      title: 'Why 24GB+ VRAM capacity governs local LLM performance',
      summary:
        'Model weights and KV context caches must reside in GPU VRAM; once a model spills into system RAM, token generation drops sharply. 24GB keeps 14B–34B quantized models fast on-device.',
    };
  }

  if (group === 'ups_power' || role.includes('ups')) {
    return {
      title: 'Pure sine-wave vs. simulated sine-wave UPS protection',
      summary:
        'Modern active-PFC workstation power supplies can trip or whine under stepped square-wave battery inverters. Pure sine-wave output switches cleanly during brownouts without dropping long jobs.',
    };
  }

  if (group === 'nvme_storage' || role.includes('nvme') || role.includes('storage')) {
    return {
      title: 'Sustained PCIe Gen4 throughput for heavy datasets & 4K timelines',
      summary:
        'Large Safetensors checkpoints and ProRes video streams require sustained multi-GB/s sequential reads plus high DRAM-cache endurance so transfers do not throttle mid-write.',
    };
  }

  if (group === 'memory_ram' || role.includes('ram') || role.includes('memory')) {
    return {
      title: 'Why 64GB+ DDR5 prevents hidden compile & container stalls',
      summary:
        'Running multiple Docker services, IDE language servers, or browser tabs quickly saturates 16GB–32GB kits, forcing silent SSD paging. Ample DDR5 headroom keeps builds deterministic.',
    };
  }

  if (group === 'monitor_display' || role.includes('display') || role.includes('monitor')) {
    if (slug === 'graphic-designer') {
      return {
        title: 'Factory Delta E < 2 calibration & wide-gamut proofing',
        summary:
          'Delta E < 2 keeps color variance below human perception so brand palettes, vector fills, and CMYK proofs match reliably across screens without repetitive test prints.',
      };
    }
    if (slug === 'gamer-setup') {
      return {
        title: '240Hz fast-IPS refresh vs. standard 60Hz/144Hz panels',
        summary:
          'At 240Hz, each frame stays visible for 4.1ms instead of 16.6ms on 60Hz glass, slashing tracking motion blur when flicking across competitive sightlines.',
      };
    }
    return {
      title: 'Ergonomic display scale & multi-panel productivity',
      summary:
        'Eye-level external IPS/OLED real estate reduces neck strain while keeping code, terminals, or timelines visible side-by-side without constant Alt-Tab switching.',
    };
  }

  if (group === 'keyboard_input' || role.includes('keyboard')) {
    if (slug === 'gamer-setup') {
      return {
        title: 'How Hall-effect magnetic rapid-trigger reduces input latency',
        summary:
          'Instead of waiting for a mechanical contact leaf to clear a fixed reset point, magnetic Hall sensors re-arm immediately on upward finger travel for sharper counter-strafing.',
      };
    }
    return {
      title: 'Hot-swap mechanical tactility for long engineering days',
      summary:
        'Gasket-mounted aluminum frames and lubed tactile switches absorb bottom-out shock while letting you replace or tune individual switches in seconds.',
    };
  }

  if (group === 'dock_hub' || role.includes('dock')) {
    return {
      title: 'Single-cable 98W Thunderbolt 4 power & display delivery',
      summary:
        'One certified 40Gbps host cable carries dual external monitor streams, gigabit/2.5GbE networking, high-speed card readers, and 98W continuous laptop charging simultaneously.',
    };
  }

  if (group === 'drawing_tablet' || role.includes('pen') || role.includes('tablet')) {
    return {
      title: 'Laminated etched glass & zero-parallax pen tracking',
      summary:
        'Optical bonding removes the air gap between the stylus nib and pixels underneath, so fine brush strokes and Bézier handles land cleanly under the tip from any angle.',
    };
  }

  if (group === 'creator_mic' || role.includes('microphone') || role.includes('mic')) {
    return {
      title: 'Dynamic cardioid pickup vs. sensitive studio condensers',
      summary:
        'Dynamic XLR capsules naturally reject keyboard clatter, PC fans, and untreated room echo while preserving close-range broadcast vocal presence.',
    };
  }

  if (group === 'creator_light' || role.includes('light')) {
    return {
      title: 'Why CRI 96+ bi-color diffusion beats harsh desk lamps',
      summary:
        'High-CRI edge-lit soft panels render accurate skin tones on camera without green/magenta spikes or high-shutter-speed flicker banding.',
    };
  }

  if (group === 'mobile_charger' || role.includes('charger') || role.includes('gan')) {
    return {
      title: 'GaN thermal efficiency in multi-port travel chargers',
      summary:
        'Gallium Nitride transistors switch with lower resistance than silicon bricks, packing 65W+ simultaneous USB-C PD fast charging for phone, tablet, and buds into a pocket shell.',
    };
  }

  if (group === 'system_workstation' || group === 'system_laptop') {
    return {
      title: 'Sustained thermal power budget vs. burst peak benchmarks',
      summary:
        'Thin chassis often throttle minutes into a render or build. The systems curated here are vetted for sustained cooling, quiet acoustic profiles, and verified I/O expansion.',
    };
  }

  return null;
}
