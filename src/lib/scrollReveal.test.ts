import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialScrollRevealState,
  pickActiveFloatingSubnavId,
  stepScrollRevealState,
} from './scrollReveal';

test('remains hidden while above or inline with menu, even when scrolling up', () => {
  let state = createInitialScrollRevealState(0);
  state = stepScrollRevealState(state, { currentY: 400, pastInlineMenu: false });
  state = stepScrollRevealState(state, { currentY: 320, pastInlineMenu: false });
  assert.equal(state.revealed, false);
});

test('reveals after cumulative slow upward scroll (2px steps) past inline menu', () => {
  let state = createInitialScrollRevealState(600);
  state = stepScrollRevealState(state, { currentY: 900, pastInlineMenu: true });
  assert.equal(state.revealed, false);

  // Simulate slow 2px trackpad scroll upward (7 steps = 14px >= 12px threshold)
  for (let y = 898; y >= 886; y -= 2) {
    state = stepScrollRevealState(state, { currentY: y, pastInlineMenu: true });
  }
  assert.equal(state.revealed, true);
  assert.equal(state.direction, 'up');
});

test('hides smoothly after cumulative downward scroll once revealed', () => {
  let state = createInitialScrollRevealState(900);
  state = stepScrollRevealState(state, { currentY: 950, pastInlineMenu: true });
  state = stepScrollRevealState(state, { currentY: 920, pastInlineMenu: true });
  assert.equal(state.revealed, true);

  // Small 4px downward jitter does not immediately hide
  state = stepScrollRevealState(state, { currentY: 924, pastInlineMenu: true });
  assert.equal(state.revealed, true);

  // Continuing downward past 14px hides cleanly
  for (let y = 928; y <= 940; y += 4) {
    state = stepScrollRevealState(state, { currentY: y, pastInlineMenu: true });
  }
  assert.equal(state.revealed, false);
  assert.equal(state.direction, 'down');
});

test('resets when scrolling back above inline menu or near top of page', () => {
  let state = createInitialScrollRevealState(800);
  state = stepScrollRevealState(state, { currentY: 1000, pastInlineMenu: true });
  state = stepScrollRevealState(state, { currentY: 960, pastInlineMenu: true });
  assert.equal(state.revealed, true);

  state = stepScrollRevealState(state, { currentY: 120, pastInlineMenu: false });
  assert.equal(state.revealed, false);
});

test('pickActiveFloatingSubnavId selects deepest passed subnav and prevents collisions', () => {
  assert.equal(
    pickActiveFloatingSubnavId([
      { id: 'hero-bar', order: 1, passed: true },
      { id: 'catalog-bar', order: 2, passed: false },
    ]),
    'hero-bar'
  );

  assert.equal(
    pickActiveFloatingSubnavId([
      { id: 'hero-bar', order: 1, passed: true },
      { id: 'catalog-bar', order: 2, passed: true },
    ]),
    'catalog-bar'
  );

  assert.equal(
    pickActiveFloatingSubnavId([
      { id: 'hero-bar', order: 1, passed: false },
      { id: 'catalog-bar', order: 2, passed: false },
    ]),
    null
  );
});
