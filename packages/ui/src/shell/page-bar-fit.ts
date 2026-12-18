/** Room the breadcrumb keeps before the actions move into the "⋯" menu, in px. */
export const CRUMBS_MIN_WIDTH = 160;
/** Gap between buttons and between the breadcrumb and the actions (gap-2), in px. */
export const BAR_GAP = 8;

/**
 * Do the page actions, in a row, still fit next to the breadcrumb? `itemWidths` are the buttons' natural widths;
 * `available` is the bar's inner width (minus what is already fixed in it). Pure, so it is tested without a DOM.
 */
export function actionsFit(itemWidths: readonly number[], available: number): boolean {
  if (itemWidths.length === 0) return true;
  const row = itemWidths.reduce((sum, w) => sum + w, 0) + BAR_GAP * (itemWidths.length - 1);
  return CRUMBS_MIN_WIDTH + BAR_GAP * 2 + row <= available;
}
