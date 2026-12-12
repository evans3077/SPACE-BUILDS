export type ScrollDirection = 'up' | 'down' | 'none';

export interface ScrollRevealState {
  lastY: number;
  anchorY: number;
  direction: ScrollDirection;
  revealed: boolean;
}

export interface ScrollRevealStepInput {
  currentY: number;
  pastInlineMenu: boolean;
  topResetThresholdPx?: number;
  revealDistancePx?: number;
  hideDistancePx?: number;
}

export function createInitialScrollRevealState(initialY = 0): ScrollRevealState {
  const safeY = Number.isFinite(initialY) ? Math.max(0, initialY) : 0;
  return {
    lastY: safeY,
    anchorY: safeY,
    direction: 'none',
    revealed: false,
  };
}

/**
 * Tracks cumulative scroll distance from the most recent turning point so both
 * coarse wheel notches and fine 1-2px trackpad/touch drags reliably reveal on
 * scroll-up and hide on scroll-down without jitter.
 */
export function stepScrollRevealState(
  prev: ScrollRevealState,
  input: ScrollRevealStepInput
): ScrollRevealState {
  const currentY = Number.isFinite(input.currentY) ? Math.max(0, input.currentY) : 0;
  const topResetThresholdPx = input.topResetThresholdPx ?? 24;
  const revealDistancePx = input.revealDistancePx ?? 12;
  const hideDistancePx = input.hideDistancePx ?? 14;

  if (!input.pastInlineMenu || currentY <= topResetThresholdPx) {
    return {
      lastY: currentY,
      anchorY: currentY,
      direction: 'none',
      revealed: false,
    };
  }

  if (currentY < prev.lastY) {
    const anchorY = prev.direction === 'up' ? prev.anchorY : prev.lastY;
    const distanceUp = anchorY - currentY;
    return {
      lastY: currentY,
      anchorY,
      direction: 'up',
      revealed: prev.revealed || distanceUp >= revealDistancePx,
    };
  }

  if (currentY > prev.lastY) {
    const anchorY = prev.direction === 'down' ? prev.anchorY : prev.lastY;
    const distanceDown = currentY - anchorY;
    return {
      lastY: currentY,
      anchorY,
      direction: 'down',
      revealed: prev.revealed && distanceDown < hideDistancePx,
    };
  }

  return prev;
}

export interface FloatingSubnavEntry {
  id: string;
  order: number;
  passed: boolean;
}

/**
 * Ensures at most one ScrollRevealSubnav claims the floating viewport slot at a
 * time by choosing the deepest (highest document order) passed inline menu.
 */
export function pickActiveFloatingSubnavId(entries: FloatingSubnavEntry[]): string | null {
  let winner: FloatingSubnavEntry | null = null;
  for (const entry of entries) {
    if (!entry.passed) continue;
    if (!winner || entry.order >= winner.order) {
      winner = entry;
    }
  }
  return winner ? winner.id : null;
}
