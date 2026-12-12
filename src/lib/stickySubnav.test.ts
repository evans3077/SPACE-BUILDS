import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHorizontalScrollEdges,
  resolveActiveSectionId,
  resolveHorizontalMaskImage,
} from './stickySubnav';

test('computeHorizontalScrollEdges disables both fades when all tabs fit', () => {
  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 0, scrollWidth: 360, clientWidth: 360 }),
    { canScrollLeft: false, canScrollRight: false }
  );
  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 0, scrollWidth: 363, clientWidth: 360 }),
    { canScrollLeft: false, canScrollRight: false }
  );
});

test('computeHorizontalScrollEdges tracks left, middle, and right overflow states accurately', () => {
  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 0, scrollWidth: 720, clientWidth: 360 }),
    { canScrollLeft: false, canScrollRight: true }
  );
  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 120, scrollWidth: 720, clientWidth: 360 }),
    { canScrollLeft: true, canScrollRight: true }
  );
  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 358, scrollWidth: 720, clientWidth: 360 }),
    { canScrollLeft: true, canScrollRight: false }
  );
});

test('resolveHorizontalMaskImage returns side-specific gradients only when overflowing', () => {
  assert.equal(resolveHorizontalMaskImage({ canScrollLeft: false, canScrollRight: false }), undefined);
  assert.match(
    resolveHorizontalMaskImage({ canScrollLeft: false, canScrollRight: true }, 24) || '',
    /calc\(100% - 24px\), transparent 100%/
  );
  assert.match(
    resolveHorizontalMaskImage({ canScrollLeft: true, canScrollRight: false }, 24) || '',
    /^linear-gradient\(to right, transparent 0px, #000 24px, #000 100%\)$/
  );
  assert.match(
    resolveHorizontalMaskImage({ canScrollLeft: true, canScrollRight: true }, 24) || '',
    /transparent 0px, #000 24px, #000 calc\(100% - 24px\), transparent 100%/
  );
});

test('resolveActiveSectionId picks the deepest section at or above clearance line', () => {
  const sections = [
    { id: 'overview', top: -240 },
    { id: 'topology', top: 88 },
    { id: 'slots', top: 140 },
    { id: 'faqs', top: 920 },
  ];

  assert.equal(resolveActiveSectionId(sections, 148), 'slots');
  assert.equal(resolveActiveSectionId(sections, 110), 'topology');
  assert.equal(resolveActiveSectionId(sections, 50), 'overview');
  assert.equal(resolveActiveSectionId([], 148), '');
});
