import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A shared() factory that calls another definition reads and writes through that instance.

const account = `import { computed, shared, state } from '@markless/core';
export const accountState = shared(() => {
	const user = state({ name: '' });
	const signedIn = computed(() => user.name !== '');
	return { ...user, signedIn, signIn(name: string) { user.name = name; } };
});
`;

const cart = `import { computed, shared, state } from '@markless/core';
import { accountState } from './account.tsrx';
export const cartState = shared(() => {
	const account = accountState();
	const cart = state({ count: 0 });
	const label = computed(() => (account.signedIn ? account.name : 'guest') + cart.count);
	return {
		...cart,
		label,
		add() { cart.count = cart.count + (account.signedIn ? 10 : 1); },
		claim() { account.signIn('cart'); },
		transfer(account: { signIn(name: string): void }) { account.signIn('handed'); },
	};
});
`;

const cartOnlyPage = `import { cartState } from './cart.tsrx';
export default function Home() @{
	const cart = cartState();
	<main>
		<p>{cart.label}</p>
		<button onClick={() => cart.add()}>add</button>
	</main>
}
`;

const errors = (result: Parameters<typeof collectTsrxModuleDiagnostics>[0]) =>
	collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');

const otherAccount = `import { shared, state } from '@markless/core';
export const accountState = shared(() => {
	const other = state({ name: 'x' });
	return { ...other, signIn(name: string) { other.name = name; } };
});
`;

async function compileApp(page: string) {
	const [, , cartModule, pageModule] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/account.tsrx', source: account, importSource: './account.tsrx' },
		{ filename: 'src/other-account.tsrx', source: otherAccount, importSource: './other-account.tsrx' },
		{ filename: 'src/cart.tsrx', source: cart, importSource: './cart.tsrx' },
		{ filename: 'src/page.tsrx', source: page },
	]);
	return { cartModule: cartModule!, pageModule: pageModule! };
}

test("a factory computed depends on the composed definition's nodes", async () => {
	const { cartModule } = await compileApp(cartOnlyPage);
	const label = cartModule.semanticGraph.graphBindings.find(
		(binding) => binding.id === 'shared:src/cart.tsrx#cartState/computed:label',
	);
	expect(label?.dependencies?.map(({ graphNodeId, path }) => [graphNodeId, path])).toEqual([
		['shared:src/account.tsrx#accountState/computed:signedIn', []],
		['shared:src/account.tsrx#accountState/state:user', ['name']],
		['shared:src/cart.tsrx#cartState/state:cart', ['count']],
	]);
});

test('the definition publishes the instance it composes and the definition behind it', async () => {
	const { cartModule } = await compileApp(cartOnlyPage);
	const [published] = cartModule.moduleGraphInterface.sharedDefinitions ?? [];
	expect(published?.composedInstances).toEqual([
		expect.objectContaining({
			localName: 'account',
			definitionId: 'shared:src/account.tsrx#accountState',
			composedBy: 'shared:src/cart.tsrx#cartState',
		}),
	]);
	expect(published?.composedDefinitions?.map((item) => item.definition.id)).toEqual([
		'shared:src/account.tsrx#accountState',
	]);
	expect(published?.methodStateReads?.map((read) => read.source)).toContain('account.signedIn');
});

test('a page that imports only the composing definition compiles its reads and its method call', async () => {
	const { pageModule } = await compileApp(cartOnlyPage);
	expect(errors(pageModule)).toEqual([]);
	expect(
		pageModule.semanticGraph.graphBindings.some(
			(binding) => binding.id === 'shared:src/account.tsrx#accountState/computed:signedIn',
		),
	).toBe(true);
});

test("a component's own instance of the same local name is not the factory's", async () => {
	const { pageModule } = await compileApp(`import { shared, state } from '@markless/core';
import { cartState } from './cart.tsrx';
export const otherState = shared(() => {
	const other = state({ name: 'x' });
	return { ...other };
});
export default function Home() @{
	const cart = cartState();
	const account = otherState();
	<main>
		<p data-label>{cart.label}</p>
		<p data-other>{account.name}</p>
	</main>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const otherRead = pageModule.stateLowering.reads.find((read) => read.source === 'account.name');
	expect(otherRead?.graphNodeId).toBe('shared:src/page.tsrx#otherState/state:other');
});

test("a call of a definition the page imports is not captured by a same-named one the cart composes", async () => {
	const { pageModule } = await compileApp(`import { cartState } from './cart.tsrx';
import { accountState } from './other-account.tsrx';
export default function Home() @{
	const cart = cartState();
	const mine = accountState();
	<main>
		<p>{cart.label}</p>
		<p>{mine.name}</p>
	</main>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const instance = pageModule.semanticGraph.sharedInstances.find((item) => item.localName === 'mine');
	expect(instance?.definitionId).toBe('shared:src/other-account.tsrx#accountState');
	const read = pageModule.stateLowering.reads.find((item) => item.source === 'mine.name');
	expect(read?.graphNodeId).toBe('shared:src/other-account.tsrx#accountState/state:other');
});

test("a component's method call is not inlined from the instance the cart composes under the same name", async () => {
	const { pageModule } = await compileApp(`import { cartState } from './cart.tsrx';
import { accountState } from './other-account.tsrx';
export default function Home() @{
	const cart = cartState();
	const account = accountState();
	<main>
		<p>{cart.label}</p>
		<button onClick={() => account.signIn('bo')}>{account.name}</button>
	</main>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const handler = pageModule.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source).toContain('shared:src/other-account.tsrx#accountState/state:other');
	expect(handler?.source).not.toContain('shared:src/account.tsrx#accountState/state:user');
});

test("a cart method that calls the composed account's method writes that account, not the page's own", async () => {
	const { pageModule } = await compileApp(`import { cartState } from './cart.tsrx';
import { accountState } from './other-account.tsrx';
export default function Home() @{
	const cart = cartState();
	const account = accountState();
	<main>
		<button onClick={() => cart.claim()}>{cart.label}</button>
		<p>{account.name}</p>
	</main>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const handler = pageModule.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source).toContain('shared:src/account.tsrx#accountState/state:user');
	expect(handler?.source).not.toContain('shared:src/other-account.tsrx#accountState/state:other');
});

test('a method parameter that shadows the composed instance is left to the caller', async () => {
	const { pageModule } = await compileApp(`import { cartState } from './cart.tsrx';
export default function Home() @{
	const cart = cartState();
	<button onClick={() => cart.transfer({ signIn() {} })}>{cart.label}</button>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const handler = pageModule.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source).toContain("account.signIn('handed')");
	expect(handler?.source).not.toContain('shared:src/account.tsrx#accountState/state:user');
});

test('a method calling a composed method that awaits a dispatch is awaited where it is called', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/box.tsrx',
		symbols: [],
		source: `import { shared, state } from '@markless/core';
export const boxState = shared(
	() => {
		const box = state({ checked: false });
		return {
			...box,
			onChange: undefined as ((next: boolean) => void) | undefined,
			toggle() {
				const next = box.checked === true ? false : true;
				box.checked = next;
				box.onChange?.(next);
			},
		};
	},
	{ scope: 'subtree' },
);
export const panelState = shared(() => {
	const box = boxState();
	const panel = state({ flips: 0 });
	return { ...panel, flip() { box.toggle(); panel.flips = panel.flips + 1; } };
}, { scope: 'subtree' });

export function BoxRoot({ checked = false, onChange, children }) @{
	const box = boxState();
	box.onChange = onChange;
	box.checked = checked;
	<div ui-checked={box.checked}>{children}</div>
}

export function PanelTrigger({ children }) @{
	const panel = panelState();
	<button onClick={() => panel.flip()}>{children}</button>
}`,
	});
	expect(errors(compiled)).toEqual([]);
	const handler = compiled.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	const flip = handler.indexOf('await (async () => {');
	const toggle = handler.indexOf('await (async () => {', flip + 1);
	expect(flip).toBeGreaterThan(-1);
	expect(toggle).toBeGreaterThan(flip);
	expect(handler.indexOf('state:panel')).toBeGreaterThan(handler.indexOf('slot:onChange'));
});

test('a page reading the composing definition directly by name derives from the account', async () => {
	const { pageModule } = await compileApp(`import { cartState } from './cart.tsrx';
export default function Home() @{
	<button onClick={() => cartState.add()}>{cartState.label}</button>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const handler = pageModule.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source).toContain('shared:src/account.tsrx#accountState/computed:signedIn');
});
