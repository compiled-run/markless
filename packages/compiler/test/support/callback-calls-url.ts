import { readFileSync } from 'node:fs';
import { transformSync } from 'rolldown/experimental';

const file = new URL('../../../web/src/fns/callback-calls.ts', import.meta.url);
const { code } = transformSync('callback-calls.ts', readFileSync(file, 'utf8'));
const url = `data:text/javascript,${encodeURIComponent(code)}`;

/** Emitted code run from a `data:` address, which cannot look a package up, with the real module behind its import. */
export const withCallbackCalls = (source: string): string =>
	source.replaceAll("'@markless/web/fns/callback-calls'", JSON.stringify(url));
