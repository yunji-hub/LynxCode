let enabled = false;
// Report preview errors through the existing workbench error protocol.
let lastPreviewError = '';
function reportPreviewError(message, stack = '') {
  const text = String(message || 'Preview error').slice(0, 16000);
  const details = String(stack || text).slice(0, 24000);
  if (details === lastPreviewError) return;
  lastPreviewError = details;
  parent.postMessage({ type: 'iframe_runtime_error', error: { message: text, stack: details } }, '*');
}
window.addEventListener('error', event => {
  if (event.target instanceof HTMLScriptElement) {
    reportPreviewError('Script load error', `Script load error: ${event.target.src}`);
    return;
  }
  if (event.target instanceof HTMLLinkElement && event.target.relList.contains('stylesheet')) {
    reportPreviewError('Stylesheet load error', `Stylesheet load error: ${event.target.href}\nCheck the CSS import URL, resource response and Vite/PostCSS diagnostics before changing the page design.`);
    return;
  }
  if (event.message) reportPreviewError(event.message, event.error?.stack || `${event.message}\n${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`);
}, true);
window.addEventListener('unhandledrejection', event => {
  reportPreviewError(event.reason?.message || String(event.reason), event.reason?.stack);
});
const watchedOverlays = new WeakSet();
function captureViteOverlay() {
  document.querySelectorAll('vite-error-overlay').forEach(overlay => {
    const shadow = overlay.shadowRoot;
    if (!shadow) return;
    const title = shadow.querySelector('.message')?.textContent || 'Vite compilation error';
    const details = ['.message', '.file', '.frame', '.stack'].map(selector => shadow.querySelector(selector)?.textContent || '').filter(Boolean).join('\n');
    if (details) reportPreviewError(title, details);
    if (!watchedOverlays.has(shadow)) {
      watchedOverlays.add(shadow);
      new MutationObserver(captureViteOverlay).observe(shadow, { childList: true, subtree: true, characterData: true });
    }
  });
}
new MutationObserver(captureViteOverlay).observe(document.documentElement, { childList: true, subtree: true });
customElements.whenDefined('vite-error-overlay').then(captureViteOverlay);
captureViteOverlay();

// Pure CSS integration failures can build and run without throwing JavaScript
// exceptions. Probe only utilities actually used by the page, in an isolated
// invisible node. Require several independent failures on two settled checks;
// responsive/prefixed/custom classes and deliberately overridden elements do
// not participate. This reports evidence, never rewrites the user's styles.
let previousUtilityFailure = '';
function checkUtilityStyles() {
  if (document.readyState !== 'complete' || !document.body) return;
  const checks = [['flex', 'display', 'flex'], ['grid', 'display', 'grid'], ['fixed', 'position', 'fixed'], ['relative', 'position', 'relative']];
  const used = checks.filter(([name]) => document.querySelector(`[class~="${name}"]`));
  if (used.length < 3) { previousUtilityFailure = ''; return; }
  const host = document.createElement('div');
  host.setAttribute('data-lynx-style-probe', '');
  host.style.cssText = 'position:fixed!important;visibility:hidden!important;pointer-events:none!important;left:-10000px!important;top:-10000px!important;';
  document.body.appendChild(host);
  const failures = [];
  try {
    for (const [name, property, expected] of used) {
      const probe = document.createElement('div');
      probe.className = name;
      host.appendChild(probe);
      const actual = getComputedStyle(probe)[property];
      if (actual !== expected) failures.push(`.${name}: expected ${property}=${expected}, received ${actual}`);
    }
  } finally { host.remove(); }
  const signature = failures.length === used.length ? failures.join('\n') : '';
  if (signature && signature === previousUtilityFailure) {
    reportPreviewError('Utility stylesheet error', `Utility stylesheet error: multiple layout utilities used on this page have no effect.\n${signature}\nInspect the imported CSS entry, Tailwind content/source scanning and PostCSS/Vite integration. This does not prove a color/theme problem.`);
  }
  previousUtilityFailure = signature;
}
window.addEventListener('load', () => {
  setTimeout(checkUtilityStyles, 1500);
  setTimeout(checkUtilityStyles, 3000);
});
const originals = new Map();
const selector = '[data-plugin-component-unique-id]';
function find(id) { return [...document.querySelectorAll(selector)].find(el => el.getAttribute('data-plugin-component-unique-id') === id); }
window.addEventListener('message', event => {
  if (event.source !== parent) return;
  const { type, data } = event.data || {};
  if (type === 'START_SELECT') enabled = true;
  if (type === 'CLOSE_SELECT') enabled = false;
  if (type === 'INJECT_ELEMENT_CHANGE') {
    const el = find(data.elementUniqueId);
    if (!el) return;
    if (!originals.has(el)) originals.set(el, { html: el.innerHTML, cls: el.className, src: el.getAttribute('src'), style: el.getAttribute('style') });
    if (data.isDeleted) el.style.display = 'none';
    else {
      if (data.newClassName !== undefined) el.setAttribute('class', data.newClassName);
      if (data.elementText !== undefined && !el.children.length) el.textContent = data.elementText;
      if (data.src) el.setAttribute('src', data.src);
      if (data.styles) el.style.cssText = data.styles;
    }
  }
  if (type === 'RESET_ELEMENT_CHANGE') {
    for (const [el, old] of originals) {
      el.innerHTML = old.html; el.setAttribute('class', old.cls || '');
      if (old.src !== null) el.setAttribute('src', old.src);
      if (old.style === null) el.removeAttribute('style'); else el.setAttribute('style', old.style);
    }
    originals.clear();
  }
});
document.addEventListener('click', event => {
  if (!enabled) return;
  event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
  const el = event.target.closest(selector);
  if (!el) return;
  const attributes = Object.fromEntries([...el.attributes].map(a => [a.name, a.value]));
  const rect = el.getBoundingClientRect();
  parent.postMessage({ type: 'SELECTED_ELEMENT', payload: { tagName: el.tagName, className: el.getAttribute('class') || '', attributes }, offset: { left: rect.left, top: rect.top } }, '*');
}, true);
// Text is edited in the preview itself; the property panel handles appearance.
document.addEventListener('dblclick', event => {
  if (!enabled) return;
  const el = event.target.closest(selector);
  if (!el || el.children.length || ['IMG','SVG','INPUT','TEXTAREA'].includes(el.tagName)) return;
  el.contentEditable = 'true'; el.focus();
  const finish = () => {
    el.removeAttribute('contenteditable');
    const attributes = Object.fromEntries([...el.attributes].map(a => [a.name, a.value]));
    attributes['data-plugin-tag-content'] = encodeURIComponent(el.textContent);
    const rect = el.getBoundingClientRect();
    parent.postMessage({ type:'SELECTED_ELEMENT', payload:{tagName:el.tagName,className:el.className,attributes,isEdit:true},offset:{left:rect.left,top:rect.top}}, '*');
  };
  el.addEventListener('blur', finish, {once:true});
}, true);
// Also lease standalone preview tabs. Traffic, visibility and user input are not usage tests.
(() => {
  if (!__LYNX_LEASES__) return;
  const clientId = crypto.randomUUID();
  let sequence = 0;
  const url = '/__lynx_preview_activity';
  const payload = release => JSON.stringify({ clientId, sequence: ++sequence, release });
  const ping = () => { fetch(url, { method: 'POST', body: payload(false), keepalive: true }).catch(() => {}); };
  const release = () => {
    const body = payload(true);
    if (!navigator.sendBeacon?.(url, body)) fetch(url, { method: 'POST', body, keepalive: true }).catch(() => {});
  };
  document.addEventListener('visibilitychange', ping);
  window.addEventListener('pagehide', release);
  window.addEventListener('pageshow', ping);
  setInterval(ping, 10000);
  ping();
})();
