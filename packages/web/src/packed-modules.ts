/**
 * The source modules each file of the published package holds, by path under `dist`: `'fns/overlay.js': ['fns/overlay']`.
 * `vp pack` fills it in. Here it is empty, because every module is its own file.
 */
export const PACKED_MODULES: Readonly<Record<string, ReadonlyArray<string>>> = {};
