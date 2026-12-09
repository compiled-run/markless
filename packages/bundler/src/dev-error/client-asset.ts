import {
	MARKLESS_DEV_ERROR_CLEAR_EVENT,
	MARKLESS_DEV_ERROR_CLIENT_ID,
	MARKLESS_DEV_ERROR_EVENT,
	MARKLESS_DEV_PAGE_EDIT_EVENT,
	MARKLESS_DEV_RELOADS_ATTRIBUTE,
	MARKLESS_DEV_RELOADS_EVENT,
} from './index.ts';
import { MARKLESS_DEV_FIX_APPLY_EVENT, MARKLESS_DEV_FIX_RESULT_EVENT } from './issued-fixes.ts';
import {
	OVERLAY_RENDERER_SOURCE,
	OVERLAY_STYLES,
	overlayVariantSource,
} from './overlay-renderer.ts';

export function createDevErrorClientAsset(viteClientUrl: string): string {
	const viteClientSuffix = '/@vite/client';
	const base = viteClientUrl.endsWith(viteClientSuffix)
		? viteClientUrl.slice(0, -viteClientSuffix.length)
		: '';
	return `import { createHotContext } from ${JSON.stringify(viteClientUrl)};
const hot = createHotContext(${JSON.stringify(MARKLESS_DEV_ERROR_CLIENT_ID)});
const ERROR_EVENT = ${JSON.stringify(MARKLESS_DEV_ERROR_EVENT)};
const CLEAR_EVENT = ${JSON.stringify(MARKLESS_DEV_ERROR_CLEAR_EVENT)};
const RELOADS_EVENT = ${JSON.stringify(MARKLESS_DEV_RELOADS_EVENT)};
const RELOADS_ATTRIBUTE = ${JSON.stringify(MARKLESS_DEV_RELOADS_ATTRIBUTE)};
const PAGE_EDIT_EVENT = ${JSON.stringify(MARKLESS_DEV_PAGE_EDIT_EVENT)};
const FIX_APPLY_EVENT = ${JSON.stringify(MARKLESS_DEV_FIX_APPLY_EVENT)};
const FIX_RESULT_EVENT = ${JSON.stringify(MARKLESS_DEV_FIX_RESULT_EVENT)};
const ELEMENT = 'markless-dev-error-overlay';
const SUPPRESSION = 'data-markless-vite-overlay-suppression';
const OPEN_IN_EDITOR = ${JSON.stringify(`${base}/__open-in-editor`)};
${overlayVariantSource}
const renderMarklessDevError = ${OVERLAY_RENDERER_SOURCE};
let currentPayload;
let observer;
let returnFocus;
const applying = new Map();
hot.on(FIX_RESULT_EVENT, (result) => { applying.get(result.id)?.(result); applying.delete(result.id); });
function onApply(id) {
  return new Promise((resolve, reject) => {
    applying.set(id, resolve);
    setTimeout(() => { if (applying.delete(id)) reject(new Error('timeout')); }, 10000);
    hot.send(FIX_APPLY_EVENT, { id });
  });
}

const styles = ${JSON.stringify(`:host{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:clamp(.75rem,3vw,2.5rem);background:#0008;color-scheme:light dark}${OVERLAY_STYLES}`)};

class MarklessDevErrorOverlay extends HTMLElement {
  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style'); style.textContent = styles; shadow.append(style);
    const panel = document.createElement('article');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'markless-dev-error-title'); panel.tabIndex = -1;
    shadow.append(panel);
    panel.addEventListener('click', (event) => event.stopPropagation());
    this.addEventListener('click', () => dismiss());
  }
  show(payload) {
    const panel = this.shadowRoot.querySelector('article');
    renderMarklessDevError(panel, payload, { openInEditor: OPEN_IN_EDITOR, variant, onApply });
    panel.setAttribute('role', 'dialog');
    const recovery = document.createElement('p'); recovery.className = 'quiet';
    recovery.textContent = 'Fixing the error clears this overlay. Press Escape or click outside to hide it for now.';
    panel.append(recovery);
  }
}
if (!customElements.get(ELEMENT)) customElements.define(ELEMENT, MarklessDevErrorOverlay);
function removeViteOverlays() { document.querySelectorAll('vite-error-overlay').forEach((node) => node.remove()); }
function suppressViteOverlay() {
  removeViteOverlays();
  if (!document.head.querySelector('style[' + SUPPRESSION + ']')) { const style = document.createElement('style'); style.setAttribute(SUPPRESSION, ''); style.textContent = 'vite-error-overlay{display:none!important}'; document.head.append(style); }
  if (!observer) { observer = new MutationObserver(removeViteOverlays); observer.observe(document.documentElement, { childList: true, subtree: true }); }
}
function dismiss() {
  const overlay = document.querySelector(ELEMENT);
  if (!overlay) return;
  overlay.remove();
  if (returnFocus && returnFocus.isConnected) returnFocus.focus();
  returnFocus = undefined;
}
function reset() {
  removeViteOverlays(); dismiss(); document.head.querySelector('style[' + SUPPRESSION + ']')?.remove(); observer?.disconnect(); observer = undefined; currentPayload = undefined;
}
function show(payload) {
  currentPayload = payload; suppressViteOverlay();
  const existing = document.querySelector(ELEMENT);
  if (!existing && document.activeElement instanceof HTMLElement) returnFocus = document.activeElement;
  existing?.remove();
  const overlay = document.createElement(ELEMENT); overlay.show(payload); document.body.append(overlay);
  overlay.shadowRoot.querySelector('article').focus();
}
hot.on(ERROR_EVENT, show);
hot.on(CLEAR_EVENT, ({ id }) => { if (currentPayload?.id === id) reset(); });
hot.on('vite:beforeFullReload', reset);
addEventListener('keydown', (event) => { if (event.key === 'Escape') dismiss(); });
if (window.__MARKLESS_DEV_ERROR__) show(window.__MARKLESS_DEV_ERROR__);
const servedAfter = document.querySelector('script[' + RELOADS_ATTRIBUTE + ']')?.getAttribute(RELOADS_ATTRIBUTE);
const report = (edit) => hot.send(RELOADS_EVENT, { reloads: servedAfter != null ? Number(servedAfter) : edit, href: location.href });
if (servedAfter != null) report();
hot.on(PAGE_EDIT_EVENT, ({ edit }) => report(edit));
`;
}
