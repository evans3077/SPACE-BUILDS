export interface HorizontalScrollEdgeInput {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
  thresholdPx?: number;
}

export interface HorizontalScrollEdges {
  canScrollLeft: boolean;
  canScrollRight: boolean;
}

/**
 * Determines whether a horizontal scrollable tab rail has overflowing items
 * to the left or right so edge fade indicators only appear where needed.
 */
export function computeHorizontalScrollEdges(
  input: HorizontalScrollEdgeInput
): HorizontalScrollEdges {
  const thresholdPx = input.thresholdPx ?? 4;
  const scrollLeft = Number.isFinite(input.scrollLeft) ? Math.max(0, input.scrollLeft) : 0;
  const scrollWidth = Number.isFinite(input.scrollWidth) ? Math.max(0, input.scrollWidth) : 0;
  const clientWidth = Number.isFinite(input.clientWidth) ? Math.max(0, input.clientWidth) : 0;

  if (scrollWidth <= clientWidth + thresholdPx) {
    return { canScrollLeft: false, canScrollRight: false };
  }

  return {
    canScrollLeft: scrollLeft > thresholdPx,
    canScrollRight: scrollLeft + clientWidth < scrollWidth - thresholdPx,
  };
}

/**
 * Builds a CSS mask-image gradient matching active overflow edges so tabs fade
 * smoothly into any theme's surface + backdrop-blur without hard color seams.
 */
export function resolveHorizontalMaskImage(
  edges: HorizontalScrollEdges,
  fadeSizePx = 28
): string | undefined {
  const fade = `${Math.max(8, fadeSizePx)}px`;
  if (edges.canScrollLeft && edges.canScrollRight) {
    return `linear-gradient(to right, transparent 0px, #000 ${fade}, #000 calc(100% - ${fade}), transparent 100%)`;
  }
  if (edges.canScrollLeft) {
    return `linear-gradient(to right, transparent 0px, #000 ${fade}, #000 100%)`;
  }
  if (edges.canScrollRight) {
    return `linear-gradient(to right, #000 0px, #000 calc(100% - ${fade}), transparent 100%)`;
  }
  return undefined;
}

export interface SectionPosition {
  id: string;
  top: number;
}

/**
 * Picks the currently active section ID for sticky section-jump bars based on
 * each section's viewport-relative top coordinate against the sticky header +
 * sub-nav clearance line.
 */
export function resolveActiveSectionId(
  sections: SectionPosition[],
  clearanceLinePx: number
): string {
  if (sections.length === 0) return '';
  let activeId = sections[0].id;
  for (const section of sections) {
    if (section.top <= clearanceLinePx) {
      activeId = section.id;
    } else {
      break;
    }
  }
  return activeId;
}
