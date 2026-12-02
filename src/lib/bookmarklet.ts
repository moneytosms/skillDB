/** Longest job description the bookmarklet sends or the Jobs page accepts. */
export const JD_MAX = 4000;

/**
 * A javascript: URL for the "Save to skillDB" bookmarklet. It reads the selected
 * text (or the page text when nothing is selected) and opens the Jobs page with it.
 * No '#' or '%' in the code: the URL parser would cut or re-encode it.
 */
export function bookmarkletHref(origin: string): string {
  const code =
    `(function(){var s=String(getSelection()).trim()||document.body.innerText||'';` +
    `var t=s.slice(0,${JD_MAX});` +
    `window.open(${JSON.stringify(origin)}+'/jobs?jd='+encodeURIComponent(t)+'&url='+encodeURIComponent(location.href))})();`;
  return `javascript:${code}`;
}

/** The job description and page link passed in by the bookmarklet, or null when there is no description. */
export function readPrefill(search: string): { jd: string; url?: string } | null {
  const params = new URLSearchParams(search);
  const jd = (params.get('jd') ?? '').trim();
  if (!jd) return null;
  const url = httpUrl(params.get('url') ?? '');
  return url ? { jd: jd.slice(0, JD_MAX), url } : { jd: jd.slice(0, JD_MAX) };
}

/** The value when it is an absolute http(s) URL, otherwise undefined. */
function httpUrl(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}
