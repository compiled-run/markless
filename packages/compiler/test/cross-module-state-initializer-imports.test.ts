import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { parseJavaScriptModule } from '../src/js-ast.ts';
import { collectModuleImports } from '../src/passes/semantic-graph/imports.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A shared() state initializer from another file is copied into the consumer's
// symbol module along with the imports it names. When the consumer file imports
// the same binding itself, the module must still import it once.

function importedLocalNames(source: string): string[] {
	const { body } = parseJavaScriptModule(source, 'symbol.js');
	return collectModuleImports(body, new Set()).map((item) => item.localName);
}

async function compileConsumer(
	files: ReadonlyArray<{ filename: string; source: string; importSource?: string }>,
) {
	const results = await compileTsrxModulesWithInterfaces(files);
	const consumer = results.at(-1)!;
	return {
		errors: collectTsrxModuleDiagnostics(consumer).filter((item) => item.severity === 'error'),
		initializers: consumer.symbolModules.modules.filter((item) => item.kind === 'state-initializer'),
	};
}

test('a copied state initializer imports a binding the consumer also imports once', async () => {
	const { errors, initializers } = await compileConsumer([
		{
			filename: 'src/runtime.ts',
			source: `export const START = { params: { font: 'inter' } };`,
			importSource: './runtime.ts',
		},
		{
			filename: 'src/store.tsui',
			source: `
import { shared, state } from '@markless/core';
import { START } from './runtime.ts';

export const createState = shared(() => {
	const t = state({ view: START, ready: false });
	return { ...t };
}, { scope: 'app' });
`,
			importSource: './store.tsui',
		},
		{
			filename: 'src/picker.tsui',
			source: `
import { computed } from '@markless/core';
import { createState } from './store.tsui';
import { START } from './runtime.ts';

export default function Picker() @{
	const t = createState();
	const font = computed(() => t.view.params.font);
	<button onClick={() => (t.ready = !t.ready)}>{font}</button>
}
`,
		},
	]);

	expect(errors).toEqual([]);
	expect(initializers).toHaveLength(1);
	expect(importedLocalNames(initializers[0]!.source)).toEqual(['START']);
});

test('an alternate-shaped consumer in another folder imports each shared binding once', async () => {
	const { errors, initializers } = await compileConsumer([
		{
			filename: 'lib/data/defaults.ts',
			source: `export const EMPTY_CART = [];\nexport const CURRENCY = 'EUR';`,
			importSource: '../data/defaults.ts',
		},
		{
			filename: 'lib/data/cart.tsui',
			source: `
import { shared, state } from '@markless/core';
import { CURRENCY, EMPTY_CART } from './defaults.ts';

export const useCart = shared(() => {
	const cart = state({ lines: EMPTY_CART, currency: CURRENCY, open: false });
	return { ...cart };
}, { scope: 'app' });
`,
			importSource: '../data/cart.tsui',
		},
		{
			filename: 'lib/shop/summary.tsui',
			source: `
import { useCart } from '../data/cart.tsui';
import { EMPTY_CART, CURRENCY } from '../data/defaults.ts';

export default function Summary() @{
	const cart = useCart();
	<aside>
		<span>{cart.currency}</span>
		<button onClick={() => (cart.open = !cart.open)}>toggle</button>
	</aside>
}
`,
		},
	]);

	expect(errors).toEqual([]);
	expect(initializers).toHaveLength(1);
	expect(importedLocalNames(initializers[0]!.source).sort()).toEqual(['CURRENCY', 'EMPTY_CART']);
});
