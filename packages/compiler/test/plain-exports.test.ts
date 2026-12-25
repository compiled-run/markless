import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// public-render-module: a .tsrx file's exported functions, constants and classes, with the module scope they reach.

const compile = async (source: string) =>
	(
		await compileTsrxModule({
			filename: 'src/cards.tsrx',
			source,
			buildId: 'build',
			resolverId: 'resolver',
			symbols: [],
		})
	).publicRenderModule.plainExports;

test('exports a function, a constant and a renamed binding with the declarations and imports they reach', async () => {
	const plain = await compile(`import { state, shared } from '@markless/core';
import { shout, unused } from './shout.ts';
import type { Card } from './card.ts';

const suffix: string = ' ready';
const lonely = 1;
function decorate(text: string) {
	return shout(text) + suffix;
}

export function cardText(card: Card): string {
	return decorate(card.title);
}
export const ready = suffix.trim();
class Deck {}
export { Deck as CardDeck };
export type Shape = { readonly title: string };
export const cards = shared(() => ({ open: state(false) }));

export default function Cards() @{
	<p>{lonely}</p>
}
`);
	expect(plain?.names).toEqual([
		{ exportName: 'cardText', localName: 'cardText' },
		{ exportName: 'ready', localName: 'ready' },
		{ exportName: 'CardDeck', localName: 'Deck' },
	]);
	expect(plain?.imports).toEqual(['import { shout } from "./shout.ts";']);
	expect(plain?.importSources).toEqual([{ source: './shout.ts', exportNames: ['cardText'] }]);
	expect(plain?.declarations.join('\n')).not.toContain('lonely');
	expect(plain?.declarations.join('\n')).not.toContain(': string');
	expect(plain?.declarations).toHaveLength(5);
});

test('a file that exports only components and shared definitions has no plain exports', async () => {
	expect(
		await compile(`import { shared, state } from '@markless/core';
export const cards = shared(() => ({ open: state(false) }));
export function Card() @{
	<p>card</p>
}
export default function Cards() @{
	<Card />
}
`),
	).toBeUndefined();
});
