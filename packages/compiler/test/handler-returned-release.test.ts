import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A handler that returns a call's value lets the page's next event start if that value is a promise; one the compiler made async to await a callback does not.

const source = `import { state } from '@markless/core';
import { save } from './save.ts';

function Picker({ onPick, onKey }: { onPick: (id: string) => void; onKey?: (key: string) => void }) @{
	<div>
		<button data-calls onClick={() => onPick('a')}>a</button>
		<button data-optional onKeydown={(event) => { onKey?.(event.key); }}>k</button>
	</div>
}

export default function Page() @{
	let picked = state('');
	let count = state(0);
	<main>
		<Picker onPick={(id) => (picked = id)} />
		<button data-returns onClick={() => save('b')}>b</button>
		<button data-reference onClick={save}>c</button>
		<button data-block onClick={() => {
			count++;
			setTimeout(() => { return save('later'); });
			return picked ? save(picked) : undefined;
		}}>d</button>
		<button data-write onClick={() => count++}>e</button>
		<p>{picked}{count}</p>
	</main>
}
`;

test('only a handler returning a call it did not await releases the queue at that promise', async () => {
	const compiled = await compileTsrxModule({ filename: '/src/page.tsrx', source, symbols: [] });
	const baseOf = new Map(
		(compiled.captureAnalysis.boundResolverRows ?? []).map((row) => [row.id, row.baseSymbolId]),
	);
	const moduleOf = (symbolId: string) =>
		compiled.symbolModules.modules.find(
			(module) => module.symbolId === (baseOf.get(symbolId) ?? symbolId),
		);
	const byEvent = compiled.protocolView.events.map((event) => {
		const modules = event.symbolIds.map(moduleOf);
		return {
			event: event.eventName,
			releases: modules.some((module) => module?.releasesQueue === true),
			async: modules.some((module) => module?.source.includes('async function')),
		};
	});
	const clicks = byEvent.filter((entry) => entry.event === 'click');
	expect(clicks).toHaveLength(5);
	expect(clicks.filter((entry) => entry.releases)).toHaveLength(3);
	expect(clicks.filter((entry) => !entry.releases && entry.async)).toHaveLength(1);
	expect(clicks.filter((entry) => !entry.releases && !entry.async)).toHaveLength(1);
	expect(byEvent.find((entry) => entry.event === 'keydown')).toMatchObject({ releases: false });

	const child = await compileTsrxModule({
		filename: '/src/cells.tsrx',
		source: `export function SortCell({ label, onSort, onKey }: { readonly label: string; readonly onSort: () => void; readonly onKey?: () => void }) @{
	<div role="columnheader" onClick={() => onSort()} onKeydown={() => onKey?.()}>{label}</div>
}
`,
		symbols: [],
	});
	// A component compiled alone calls its callback prop as a plain function; that promise is the parent's, not this handler's.
	expect(child.symbolModules.modules.filter((module) => module.releasesQueue)).toEqual([]);
	expect(child.symbolModules.modules.some((module) => module.source.includes('"onSort"'))).toBe(
		true,
	);
	const block = compiled.symbolModules.modules.find((module) =>
		module.source.includes("save('later')"),
	)!;
	expect(block.source).toContain("return save('later')");
	expect(block.source).toContain('marklessReleaseReturned(context,');
	expect(block.source).toContain('from "@markless/web/fns/returned-release"');
});

test('a local function counts only when its own body returns a call; a state method or element call never does', async () => {
	const compiled = await compileTsrxModule({
		filename: '/src/local.tsrx',
		source: `import { element, state } from '@markless/core';
import { save } from './save.ts';

export default function Page() @{
	let picked = state('');
	const items = state(['a']);
	const field = element<HTMLInputElement>();
	function decide(id: string) {
		picked = id;
		return save(id);
	}
	function pick(id: string) {
		picked = id;
	}
	<main>
		<button data-decide onClick={() => decide('a')}>a</button>
		<button data-pick onClick={() => pick('b')}>b</button>
		<button data-push onClick={() => items.push('c')}>c</button>
		<input el={field} />
		<button data-focus onClick={() => field.focus()}>d</button>
		<p>{picked}{items.length}</p>
	</main>
}
`,
		symbols: [],
	});
	const releasing = compiled.symbolModules.modules.filter((module) => module.releasesQueue);
	expect(releasing).toHaveLength(1);
	expect(releasing[0]!.source).toContain('save(');
});
