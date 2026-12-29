import type { MARKLESS_SSR_CALLBACKS_PROP as SsrCallbacksProp } from './ssr.ts';

// `ssr.ts` keeps its own: importing this one puts a module only a component that renders itself needs on every page.
export const MARKLESS_SSR_CALLBACKS_PROP: typeof SsrCallbacksProp = '__marklessSsrCallbacks';
