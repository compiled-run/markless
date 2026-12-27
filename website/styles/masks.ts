/** Hashed URLs of the code-strip masks global.css loads, so the document head can preload them for the first paint. */
export const maskUrls: readonly string[] = Object.values(import.meta.glob<string>('./masks/*.svg', { query: '?url', import: 'default', eager: true }));
