/** Shared physical page geometry for browser previews and downloadable PDFs (96 CSS px/inch). */
export const PAGE_WIDTH_PX = (210 * 96) / 25.4;
export const PAGE_HEIGHT_PX = (297 * 96) / 25.4;

/** Each browser column is one A4 page; the browser respects the template's break rules. */
export const PAGE_LAYOUT_STYLE = `width:${PAGE_WIDTH_PX}px;height:${PAGE_HEIGHT_PX}px;column-width:${PAGE_WIDTH_PX}px;column-gap:0;column-fill:auto;`;

/** Small rounding differences in CSS mm must not create an empty extra page. */
export function pageCount(root: HTMLElement): number {
	return Math.max(1, Math.ceil(root.scrollWidth / PAGE_WIDTH_PX - 0.05));
}
