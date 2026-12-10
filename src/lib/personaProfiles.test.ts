import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPersonaProfile,
  getPersonaSurfaceStyle,
  getSlotEducationNote,
  getSlotRecommendation,
  STOREFRONT_TRUST_STANDARD,
} from './personaProfiles';

const BUILTIN_SLUGS = [
  'ai-workforce',
  'developers-dream',
  'home-office-setup',
  'gamer-setup',
  'graphic-designer',
  'content-creator',
  'mobile-ecosystem',
];

test('every built-in persona has complete framing, visual tokens, social proof, and trust metadata', () => {
  for (const slug of BUILTIN_SLUGS) {
    const profile = getPersonaProfile(slug);
    assert.equal(profile.slug, slug);
    assert.ok(profile.whoItIsFor.length > 20, `${slug} missing whoItIsFor`);
    assert.ok(profile.tabTagline.length >= 4, `${slug} missing tabTagline`);
    assert.ok(profile.outcomeBullets.length >= 3, `${slug} needs at least 3 outcomeBullets`);
    assert.ok(profile.curatedRationale.length > 30, `${slug} missing curatedRationale`);
    assert.match(profile.accentColor, /^#[0-9A-Fa-f]{6}$/);
    assert.ok(profile.popularityCue.length > 10, `${slug} missing popularityCue`);
    assert.ok(profile.communityProof.quote.length > 25, `${slug} missing community quote`);
    assert.ok(profile.communityProof.authorInitials.length >= 2);
    assert.ok(profile.communityProof.authorRole.length > 4);
    assert.ok(profile.shipWindow.length > 5);
    assert.ok(profile.warrantyLabel.length > 5);

    const surface = getPersonaSurfaceStyle(slug);
    assert.equal(surface.accentColor, profile.accentColor);
    assert.ok(surface.inkColor.includes('var(--text-primary)'));
    assert.ok(surface.tintBg.startsWith('rgba('));
    assert.ok(surface.borderTint.startsWith('rgba('));
    assert.ok(surface.glowBg.startsWith('rgba('));
  }
});

test('custom or unknown persona slugs fall back cleanly without errors', () => {
  const custom = getPersonaProfile('audio-mastering-rig', 'Audio Mastering Rig');
  assert.equal(custom.slug, 'audio-mastering-rig');
  assert.ok(custom.whoItIsFor.includes('Audio Mastering Rig'));
  assert.equal(custom.outcomeBullets.length, 3);
  assert.ok(custom.communityProof.quote.length > 10);
  assert.equal(STOREFRONT_TRUST_STANDARD.nextSteps.length, 3);
});

test('slot recommendation prompts return targeted advice for high-impact slots', () => {
  const upsRec = getSlotRecommendation('ai-workforce', 'ups_power', 'Training Run UPS Backup');
  assert.ok(upsRec && upsRec.toLowerCase().includes('ups'));

  const designDisplayRec = getSlotRecommendation(
    'graphic-designer',
    'monitor_display',
    'Color-Calibrated 4K Display(s)'
  );
  assert.ok(designDisplayRec && designDisplayRec.includes('×2'));

  const noneRec = getSlotRecommendation('home-office-setup', 'laptop_bag', 'Travel Bag');
  assert.equal(noneRec, null);
});

test('educational micro-content returns targeted hardware notes for core slots', () => {
  const gpuNote = getSlotEducationNote('ai-workforce', 'ai_gpu', 'AI Compute GPU');
  assert.ok(gpuNote && gpuNote.title.includes('24GB+ VRAM'));

  const upsNote = getSlotEducationNote('ai-workforce', 'ups_power', 'Training Run UPS Backup');
  assert.ok(upsNote && upsNote.summary.toLowerCase().includes('sine-wave'));

  const hallNote = getSlotEducationNote('gamer-setup', 'keyboard_input', 'Esports Keyboard');
  assert.ok(hallNote && hallNote.title.toLowerCase().includes('hall-effect'));

  const colorNote = getSlotEducationNote('graphic-designer', 'monitor_display', 'Studio 4K Monitor');
  assert.ok(colorNote && colorNote.title.includes('Delta E < 2'));

  const dockNote = getSlotEducationNote('developers-dream', 'dock_hub', 'Thunderbolt Dock');
  assert.ok(dockNote && dockNote.title.includes('98W Thunderbolt 4'));
});
