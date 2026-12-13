/*
  We build screens from HTML strings. Anything the USER typed (goal titles,
  notes, the letter) must go through escapeHtml first. Otherwise a goal named
  <img src=x onerror=alert(1)> would run as code: that's an XSS attack.
*/
export function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
