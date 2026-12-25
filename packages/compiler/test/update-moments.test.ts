import { expect, test } from 'vitest';

const MOMENTS = 'web/fns/update-moments';

async function compile(markup: string) {
	const { compileTsrxModule } = await import('../src/index.ts');
	return compileTsrxModule({
		filename: '/workspace/src/Shelf.tsrx',
		symbols: [],
		source: `import { state } from '@markless/core';
		import { measure, settle } from './measure.ts';
		export default function Shelf() @{
			let wide = state(false);
			<section>
				<button onClick={() => { wide = !wide; }}>Switch</button>
				${markup}
			</section>
		}`,
	});
}

test('an update moment handler is called with positional arguments, imported or inline', async () => {
	const result = await compile(
		`<ol onBeforeUpdate={measure} onAfterUpdate={(shelf, taken) => settle(shelf, taken)} class={wide ? 'wide' : 'narrow'}><li>x</li></ol>`,
	);
	const sources = result.symbolModules.modules.map((module) => module.source);
	expect(sources.some((source) => source.includes('return measure(...context.args ?? []);'))).toBe(true);
	expect(
		sources.some(
			(source) =>
				source.includes('const shelf = context.args?.[0];') &&
				source.includes('const taken = context.args?.[1];') &&
				source.includes('return settle(shelf, taken);'),
		),
	).toBe(true);
});

test('only the moment handlers demand the module that calls them, and the page takes the full resume path', async () => {
	const result = await compile(`<ol onAfterUpdate={settle} class={wide ? 'wide' : 'narrow'}><li>x</li></ol>`);
	for (const map of Object.values(result.runtimeDemandMaps)) {
		const demanding = map.symbols.filter((symbol) => symbol.runtimeModuleIds.includes(MOMENTS));
		expect(demanding.map((symbol) => symbol.kind)).toEqual(['event-handler']);
		const click = map.actions.find((action) => action.eventName === 'click')!;
		expect(click.runtimeModuleIds).toContain('web/resume-runtime-start');
		expect(click.runtimeModuleIds).not.toContain(MOMENTS);
	}
});

test('a module without update moments never names the module', async () => {
	const result = await compile(`<ol class={wide ? 'wide' : 'narrow'}><li>x</li></ol>`);
	for (const map of Object.values(result.runtimeDemandMaps))
		expect(JSON.stringify(map)).not.toContain(MOMENTS);
});

async function compileRow(leaving: string) {
	const { compileTsrxModule } = await import('../src/index.ts');
	return compileTsrxModule({
		filename: '/workspace/src/Shelf.tsrx',
		symbols: [],
		source: `import { state } from '@markless/core';
		import { fade } from './fade.ts';
		export default function Shelf() @{
			let items = state([1, 2]);
			<section>
				<ul>
					@for (const item of items; key item) {
						<li ${leaving}={fade}>{item}</li>
					}
				</ul>
				<button onClick={() => { items = items.slice(1); }}>Drop</button>
			</section>
		}`,
	});
}

test('onBeforeRemove on a row is an event handed the element positionally, and demands the moments module', async () => {
	const result = await compileRow('onBeforeRemove');
	expect(result.symbolModules.modules.some((module) => module.source.includes('return fade(...context.args ?? []);'))).toBe(true);
	for (const map of Object.values(result.runtimeDemandMaps))
		expect(map.symbols.filter((symbol) => symbol.runtimeModuleIds.includes(MOMENTS))).toHaveLength(1);
});

test('the old name exit is not the leaving prop: it calls nothing and demands no moments module', async () => {
	const result = await compileRow('exit');
	expect(result.symbolModules.modules.some((module) => module.source.includes('fade(...context.args'))).toBe(false);
	for (const map of Object.values(result.runtimeDemandMaps)) expect(JSON.stringify(map)).not.toContain(MOMENTS);
});

test('a before moment declaring a second parameter is an ordinary before moment that demands only the moments module', async () => {
	const result = await compile(`<ol onBeforeUpdate={(shelf, extra) => extra} class={wide ? 'a' : 'b'}><li>x</li></ol>`);
	expect(result.protocolView.events.map((event) => event.eventName)).toContain('beforeupdate');
	for (const map of Object.values(result.runtimeDemandMaps)) {
		const moment = map.symbols.filter((symbol) => symbol.runtimeModuleIds.includes(MOMENTS));
		expect(moment).toHaveLength(1);
		expect(moment[0]!.runtimeModuleIds.filter((id) => id.includes('update-moments'))).toEqual([MOMENTS]);
	}
});

async function compileChildAndPage(childMarkup: string) {
	const { compileTsrxModule } = await import('../src/index.ts');
	const child = await compileTsrxModule({
		filename: '/workspace/src/Strip.tsrx',
		symbols: [],
		source: `import { state } from '@markless/core';
		import { measure } from './measure.ts';
		export function Strip() @{
			let wide = state(false);
			<section>
				<button onClick={() => { wide = !wide; }}>Switch</button>
				${childMarkup}
			</section>
		}`,
	});
	const wrapper = await compileTsrxModule({
		filename: '/workspace/src/Frame.tsrx',
		symbols: [],
		source: `import { Strip } from './Strip.tsrx';
		export function Frame() @{
			<div><Strip /></div>
		}`,
		importedModuleInterfaces: { './Strip.tsrx': child.moduleGraphInterface },
	});
	const page = await compileTsrxModule({
		filename: '/workspace/src/Page.tsrx',
		symbols: [],
		source: `import { state } from '@markless/core';
		import { Frame } from './Frame.tsrx';
		export default function Page() @{
			let count = state(0);
			<main>
				<button onClick={() => { count = count + 1; }}>{count}</button>
				<Frame />
			</main>
		}`,
		importedModuleInterfaces: { './Frame.tsrx': wrapper.moduleGraphInterface },
	});
	return { child, wrapper, page };
}

test('a page learns from the analysis that a component it renders, two deep, has update moments, and takes the full resume path', async () => {
	const { child, wrapper, page } = await compileChildAndPage(
		`<ol onAfterUpdate={(list) => list.className} class={wide ? 'wide' : 'narrow'}><li>x</li></ol>`,
	);
	for (const { moduleGraphInterface } of [child, wrapper, page]) {
		expect(moduleGraphInterface.updateMoments).toBe(true);
	}
	expect(wrapper.moduleGraphInterface.render.components[0]!.updateMoments).toBe(true);
	for (const map of Object.values(page.runtimeDemandMaps)) {
		const click = map.actions.find((action) => action.eventName === 'click')!;
		expect(click.runtimeModuleIds).toContain('web/resume-runtime-start');
	}
});

test('a page rendering no component with update moments does not carry the fact', async () => {
	const { page } = await compileChildAndPage(`<ol class={wide ? 'a' : 'b'}><li>x</li></ol>`);
	expect(page.moduleGraphInterface.updateMoments).toBeUndefined();
});

async function momentWriteErrors(body: string, markup: string) {
	const { compileTsrxModule, collectTsrxModuleDiagnostics } = await import('../src/index.ts');
	const result = await compileTsrxModule({
		filename: '/workspace/src/Tally.tsrx',
		symbols: [],
		source: `import { state } from '@markless/core';
		import { settle } from './settle.ts';
		export default function Tally() @{
			let count = state(0);
			let settled = state(0);
			let items = state([1, 2]);
			${body}
			<section>
				<button onClick={() => { count = count + 1; items = items.slice(1); }}>Add</button>
				${markup}
			</section>
		}`,
	});
	return collectTsrxModuleDiagnostics(result).filter((diagnostic) => diagnostic.code === 'MARKLESS_UPDATE_MOMENT_WRITES_STATE');
}

test('a moment handler the build can see writing state is a compile error naming the prop and the write', async () => {
	const inline = await momentWriteErrors('', `<p onAfterUpdate={() => { settled = settled + 1; }}>{count}</p>`);
	expect(inline.map((error) => [error.severity, error.title, error.source])).toEqual([['error', 'onAfterUpdate cannot write state', 'settled']]);
	expect(inline[0]!.message).toContain('The onAfterUpdate function writes the state `settled`.');

	const bodyFunction = await momentWriteErrors('const mark = (row) => { settled = settled + 1; };', `<p onBeforeUpdate={mark}>{count}</p>`);
	expect(bodyFunction.map((error) => error.title)).toEqual(['onBeforeUpdate cannot write state']);

	const leaving = await momentWriteErrors('', `<ul>@for (const item of items; key item) {<li onBeforeRemove={() => { settled = item; }}>{item}</li>}</ul>`);
	expect(leaving.map((error) => error.title)).toEqual(['onBeforeRemove cannot write state']);
});

test('a moment handler that only reads, or an imported one the build cannot see into, is no compile error', async () => {
	expect(await momentWriteErrors('', `<p onAfterUpdate={(element) => element.dataset.count = String(count)}>{count}</p>`)).toEqual([]);
	expect(await momentWriteErrors('', `<p onAfterUpdate={settle}>{count}</p>`)).toEqual([]);
});
