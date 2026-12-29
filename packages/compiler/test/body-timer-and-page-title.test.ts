import { describe, expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function warned(source: string, code: string, options: { documentTitle?: boolean } = {}) {
	const compiled = await compileTsrxModule({
		filename: 'pages/index.tsui',
		symbols: [],
		source,
		...options,
	});
	return compiled.semanticGraph.diagnostics
		.filter((diagnostic) => diagnostic.code === code)
		.map(({ severity, primarySpan }) => ({
			severity,
			at: source.slice(primarySpan!.start, primarySpan!.end),
		}));
}

describe('a timer in a component body', () => {
	const timers = (body: string, markup = '<button onClick={() => n++}>{n}</button>', top = '') =>
		warned(
			`import { computed, shared, state } from '@markless/core';
${top}
export default function Clock() @{
	let n = state(0);
	${body}
	${markup}
}
`,
			'MARKLESS_TIMER_IN_BODY',
		);

	test.each([
		['setInterval', 'setInterval(() => n++, 1000);', 'setInterval(() => n++, 1000)'],
		['setTimeout', 'setTimeout(() => n++, 1000);', 'setTimeout(() => n++, 1000)'],
		['one off window', 'window.setInterval(() => n++, 1000);', 'window.setInterval(() => n++, 1000)'],
		['one that is kept', 'const id = setInterval(() => n++, 9);', 'setInterval(() => n++, 9)'],
		['one under an if', 'if (n < 5) setTimeout(() => n++, 9);', 'setTimeout(() => n++, 9)'],
	])('warns of %s', async (_name, body, at) => {
		expect(await timers(body)).toEqual([{ severity: 'warning', at }]);
	});

	test.each([
		['a handler', '', '<button onClick={() => setTimeout(() => n++, 9)}>{n}</button>'],
		[
			'attach',
			'',
			'<p attach={() => { const id = setInterval(() => n++, 9); return () => clearInterval(id); }}>{n}</p>',
		],
		['a function in the body', 'const later = () => setTimeout(() => n++, 9);', '<button onClick={later}>{n}</button>'],
		[
			'a wait inside a computed',
			'const slow = computed(async () => { await new Promise((done) => setTimeout(done, 9)); return n; });',
			'@try { <button onClick={() => n++}>{slow}</button> } @pending { <p>wait</p> }',
		],
		['a type', 'type Timer = ReturnType<typeof setTimeout>;'],
		['a name passed on', 'const start = setTimeout;'],
	])('says nothing of one in %s', async (_name, body, markup?) => {
		expect(await timers(body, markup)).toEqual([]);
	});

	test('says nothing of a function of the same name the file declares or imports', async () => {
		const imported = "import { setTimeout } from './clock.ts';";
		expect(await timers('setTimeout(() => {}, 9);', undefined, imported)).toEqual([]);
		const declared = 'const setInterval = (tick: () => void) => tick;';
		expect(await timers('setInterval(() => {});', undefined, declared)).toEqual([]);
	});
});

describe('a page with its own title', () => {
	const titles = (markup: string, documentTitle = true, more = '') =>
		warned(
			`${more}export default function Page() @{
	let n = 1;
	${markup}
}
`,
			'MARKLESS_PAGE_TITLE_IGNORED',
			documentTitle ? { documentTitle } : {},
		);
	const beside = '<><title>Talks</title><main>{n}</main></>';

	test('warns when the document has a title too', async () => {
		const at = [{ severity: 'warning', at: '<title>Talks</title>' }];
		expect(await titles(beside)).toEqual(at);
		expect(await titles('<main><title>Talks</title>{n}</main>')).toEqual(at);
	});

	test.each([
		['the document has none', beside, false],
		['the title belongs to an svg', '<main><svg><title>Talks</title></svg>{n}</main>', true],
		['a component decides where the title goes', '<main><Icon><title>Talks</title></Icon></main>', true],
	])('says nothing when %s', async (_name, markup, documentTitle) => {
		const icon = markup.includes('Icon') ? 'function Icon({ children }) @{ <svg>{children}</svg> }\n' : '';
		expect(await titles(markup, documentTitle, icon)).toEqual([]);
	});
});
