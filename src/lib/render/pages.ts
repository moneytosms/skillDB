// Page count of a typst.ts SVG: one <g class="typst-page"> per page.
export const countPages = (svg: string) => svg.split('class="typst-page"').length - 1;
