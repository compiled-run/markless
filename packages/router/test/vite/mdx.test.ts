import { describe, expect, it } from 'vitest';
import { parseSync } from 'rolldown/utils';
import { transformMdxRoute } from '../../src/vite/mdx.ts';
import { createMdxRenderDataSurface } from '../../src/vite/runtime/mdx-route.ts';
import { marklessOwningSurface } from '../../../web/src/prerender/owning-surface.ts';
import { servedRenderDataSourceReference } from '../../../bundler/src/served-render-data.ts';

describe('Markless Router MDX transform', () => {
	it.each(['markless-resume', 'markless-route'])(
		'defers static page data until rendering is demanded in %s',
		async (query) => {
			const marker = 'Static prose must stay dormant during a counter click';
			const code = await transformMdxRoute(
				`import Control from './Control.tsui';\n\n# ${marker}\n\n<Control value={8} />`,
				`/project/pages/interaction.mdx?${query}`,
			);
			const parsed = parseSync('interaction.js', code);
			expect(parsed.errors).toEqual([]);
			const data = parsed.program.body
				.flatMap((node) => (node.type === 'VariableDeclaration' ? node.declarations : []))
				.find(
					(node) =>
						node.id.type === 'Identifier' && node.id.name === 'marklessMdxRenderData',
				)?.init;
			if (!data || data.type !== 'ArrowFunctionExpression')
				throw new Error('render data must remain a lazy factory');
			expect(code.indexOf(marker)).toBeGreaterThan(data.start);
			expect(code.indexOf(marker)).toBeLessThan(data.end);
		},
	);

	it('turns static markdown route content into a Markless SSR artifact', async () => {
		const code = await transformMdxRoute(
			`# Docs

This page is static markdown.
`,
			'/project/pages/docs.mdx',
		);

		expect(code).toContain('renderSsr()');
		expect(code).toContain('<h1>Docs</h1>');
		expect(code).toContain('<p>This page is static markdown.</p>');
		expect(code).toContain('renderData: marklessMdxRenderData');
		expect(code).toContain('export default marklessMdxPage');
	});

	it('static markdown routes declare every identifier the page object references', async () => {
		const code = await transformMdxRoute('# Docs\n', '/project/pages/docs.mdx');
		// 0.3.1 emitted `storageSeeds: marklessMdxStorageSeeds` here without declaring it,
		// so every static .mdx page threw ReferenceError at load.
		expect(code).toContain('storageSeeds: []');
		expect(code).not.toContain('marklessMdxStorageSeeds');
		// The emitted module must evaluate.
		const { default: page } = await import(
			`data:text/javascript;base64,${Buffer.from(code.replace(/^import .*$/m, 'const createMdxRenderDataSurface = () => ({});')).toString('base64')}`
		);
		expect(page.storageSeeds).toEqual([]);
		expect(page.renderSsr().html).toContain('<h1>Docs</h1>');
	});

	it('renders markdown route content through a real markdown AST', async () => {
		const code = await transformMdxRoute(
			`# Docs

- **Fast** routes
- [Guide](./guide)
`,
			'/project/pages/docs.mdx',
		);

		expect(code).toContain('<ul>');
		expect(code).toContain('<strong>Fast</strong>');
		expect(code).toContain('<a href=\\"./guide\\">Guide</a>');
	});

	it('turns MDX routes with TSUI children into a resumable Markless SSR artifact', async () => {
		const code = await transformMdxRoute(
			`import InteractiveCounter from '../../components/InteractiveCounter.tsui';

# Body

<InteractiveCounter />
`,
			'/project/pages/docs/[...slug].mdx',
		);

		expect(code).toContain(
			`import InteractiveCounter from "../../components/InteractiveCounter.tsui";`,
		);
		expect(code).toContain('renderSsr(props = {}, marklessMdxRenderContext)');
		expect(code).not.toContain('renderCsr(props = {})');
		expect(code).toContain('renderData: marklessMdxRenderData');
		expect(code).toContain('preload()');
		expect(code).toContain('InteractiveCounter.preload?.()');
		expect(code).toContain('resumeContainerEvent(input)');
		expect(code).toContain(`'@markless/core/web/resume'`);
		expect(code).toContain(`'@markless/router/vite/runtime/mdx-route'`);
		expect(code).toContain(`../../components/InteractiveCounter.tsui?markless-symbols`);
		expect(code).toContain(`../../components/InteractiveCounter.tsui?markless-render-data`);
		expect(code).toContain('modules[0].marklessPrerenderData');
		expect(code).not.toContain('modules[0].marklessRenderData');
		expect(code).toContain('renderMdxChild(marklessMdxChildren, InteractiveCounter');
		expect(code).toContain('<h1>Body</h1>');
	});

	// Minting a row in the browser composes the page surface from each island's render
	// data; a raw `marklessRenderData` has no `rootComponentName`, so the first row
	// minted on a dev or resumed page threw MARKLESS_MDX_RENDER_DATA_ROOT_MISSING.
	it('every MDX route variant composes its islands from their linked surfaces', async () => {
		const surface = {
			rootComponentName: 'Steps',
			renderData: { chunks: [] },
			components: { Steps: {} },
			imports: {},
		};
		const island = {
			marklessRenderData: { root: { componentName: 'Steps' } },
			marklessPrerenderData: surface,
		};
		for (const id of [
			'/project/pages/steps.mdx',
			'/project/pages/steps.mdx?markless-resume',
			'/project/pages/steps.mdx?markless-route',
		]) {
			const code = await transformMdxRoute(
				`import Steps from './Steps.tsui';\n\n# Steps\n\n<Steps />\n`,
				id,
			);
			const declared = (name: string) => {
				const init = parseSync('route.js', code)
					.program.body.flatMap((node) =>
						node.type === 'VariableDeclaration' ? node.declarations : [],
					)
					.find((node) => node.id.type === 'Identifier' && node.id.name === name)?.init;
				return init ? code.slice(init.start, init.end) : undefined;
			};
			const loader = declared('marklessMdxRenderData');
			expect(loader, id).toBeDefined();
			const load = new Function(
				'createMdxRenderDataSurface',
				'marklessImport',
				`const marklessMdxParts = ${declared('marklessMdxParts') ?? '[]'};\nreturn ${loader!.replaceAll('import(', 'marklessImport(')};`,
			)(createMdxRenderDataSurface, async () => island) as () => Promise<unknown>;
			const composed = await load();
			expect(marklessOwningSurface(composed as never, 'Steps')?.surface, id).toEqual(surface);
		}
	});

	// A composed page reaches an island's own module only lazily, through the
	// `?markless-symbols` loader on the first dispatch that needs a symbol - after
	// the runtime start has already asked once whether an overlay loader exists.
	// The route module itself has to name the behaviour, or a served docs page
	// never installs the stack and an outside press closes nothing.
	it('composed routes install the overlay loader before any island resumes', async () => {
		const code = await transformMdxRoute(
			`import Share from '../../components/Share.tsui';

# Body

<Share />
`,
			'/project/pages/docs/popover.mdx',
		);

		expect(code).toContain('globalThis.__marklessOverlay ??=');
		expect(code).toContain(`import('@markless/web/fns/overlay')`);
		expect(code.indexOf('globalThis.__marklessOverlay ??=')).toBeLessThan(
			code.indexOf('export function resumeContainerEvent'),
		);
	});

	// Same reach as the overlay loader: a part deriving its place from its
	// family's roster needs the live roster at runtime start, and the island
	// module that would name the loader has not loaded yet.
	it('composed and resume routes install the roster loader before any island resumes', async () => {
		for (const id of [
			'/project/pages/docs/beads.mdx',
			'/project/pages/docs/beads.mdx?markless-resume',
		]) {
			const code = await transformMdxRoute(
				`import Necklace from '../../components/Necklace.tsui';

# Beads

<Necklace />
`,
				id,
			);

			expect(code).toContain(
				"globalThis.__marklessRosterResume ??= () => import('@markless/web/fns/roster-resume');",
			);
			expect(code.indexOf('globalThis.__marklessRosterResume ??=')).toBeLessThan(
				code.indexOf('export function resumeContainerEvent'),
			);
		}
	});

	it('composed and resume routes install the async planes loader before any island resumes', async () => {
		for (const id of ['/project/pages/docs/weather.mdx', '/project/pages/docs/weather.mdx?markless-resume']) {
			const code = await transformMdxRoute(
				`import Forecast from '../../components/Forecast.tsui';

# Weather

<Forecast />
`,
				id,
			);

			expect(code).toContain("import('@markless/web/fns/async-plane')");
			expect(code.indexOf('globalThis.__marklessAsyncPlanes ??=')).toBeGreaterThan(-1);
			expect(code.indexOf('globalThis.__marklessAsyncPlanes ??=')).toBeLessThan(
				code.indexOf('export function resumeContainerEvent'),
			);
		}
	});

	it('static markdown routes name no overlay, roster or async planes loader', async () => {
		const code = await transformMdxRoute('# Docs\n', '/project/pages/docs.mdx');
		expect(code).not.toContain('__marklessOverlay');
		expect(code).not.toContain('__marklessRosterResume');
		expect(code).not.toContain('__marklessAsyncPlanes');
	});

	it('links MDX child render data through the materialized route context', async () => {
		const code = await transformMdxRoute(
			`import InteractiveCounter from '../../components/InteractiveCounter.tsui';

<InteractiveCounter />
`,
			'/project/pages/docs/[...slug].mdx?markless-route',
		);

		expect(code).toContain(
			'../../components/InteractiveCounter.tsui?markless-render-data&markless-reached-from=%2Fproject%2Fpages%2Fdocs%2F%5B...slug%5D.mdx',
		);
		expect(code).toContain('modules[0].marklessPrerenderData');
		expect(code).not.toContain('modules[0].marklessRenderData');
	});

	it('navigation modules load render data without server-rendering component imports', async () => {
		const code = await transformMdxRoute(
			`import Summary from '../../components/Summary.tsui';
import Choices from '../../components/Choices.tsui';

# Options

<Choices label="Pick one" />
<Summary count={3} />
`,
			'/project/pages/options.mdx?markless-route',
		);

		expect(code).not.toContain('import Summary from');
		expect(code).not.toContain('import Choices from');
		expect(code).not.toContain('@markless/core/web/resume');
		expect(code).not.toContain('renderSsr');
		expect(code).toContain('renderData: marklessMdxRenderData');
		expect(code).toContain('loadSymbol: marklessMdxLoadSymbol');
		expect(code).toContain('Choices.tsui?markless-symbols');
		expect(code).toContain('Summary.tsui?markless-render-data');
		expect(code).toContain('"label": "Pick one"');
		expect(code).toContain('"count": 3');
		expect(code).toContain('globalThis.__marklessOverlay ??=');
	});

	it('resume modules leave component render data lazy and omit server rendering', async () => {
		const code = await transformMdxRoute(
			`import Meter from './Meter.tsui';\n\n<Meter value={8} />`,
			'/project/pages/meter.mdx?markless-resume',
		);
		expect(code).not.toContain('import Meter from');
		expect(code).not.toContain('renderSsr');
		expect(code).toContain('export function resumeContainerEvent(input)');
		expect(code).not.toContain('import { resumeFromPayloadDocument }');
		expect(code).toContain("import('@markless/core/web/resume')");
		expect(code).toContain(
			'tryResumeMdxScalar(input, marklessMdxLoadScalarPlan, marklessMdxLoadSymbol)',
		);
		expect(code).toContain('loadScalarActionPlan');
		expect(code).toContain('./Meter.tsui?markless-symbols&markless-scalar-plans');
		expect(code).toContain('renderData: marklessMdxRenderData');
		expect(code).toContain(
			`return Promise.all([import(${JSON.stringify(servedRenderDataSourceReference('./Meter.tsui?markless-render-data'))})])`,
		);
		expect(code).toContain('modules[0].marklessPrerenderData');
	});

	// The host reads storage seeds off the page artifact, which for an MDX route is
	// the composed module, not the .tsui child that declared the cell.
	it('gathers each TSUI child storage seed onto the MDX page artifact', async () => {
		const code = await transformMdxRoute(
			`import ThemeToggle from '../../components/ThemeToggle.tsui';
import Density from '../../components/Density.tsui';

<ThemeToggle />

<ThemeToggle />

<Density />
`,
			'/project/pages/docs/[...slug].mdx',
		);

		expect(code).toContain(
			'const marklessMdxStorageSeeds = [...(ThemeToggle.storageSeeds ?? []), ...(Density.storageSeeds ?? [])];',
		);
		expect(code).toContain('storageSeeds: marklessMdxStorageSeeds');
	});

	it('reads TSUI imports and component placeholders from the MDX AST', async () => {
		const code = await transformMdxRoute(
			`import InteractiveCounter
  from '../../components/InteractiveCounter.tsui';

# Body

<InteractiveCounter
/>
`,
			'/project/pages/docs/[...slug].mdx',
		);

		expect(code).toContain(
			`import InteractiveCounter from "../../components/InteractiveCounter.tsui";`,
		);
		expect(code).toContain('renderMdxChild(marklessMdxChildren, InteractiveCounter');
	});

	it('creates a separate placement for each repeated TSUI child', async () => {
		const code = await transformMdxRoute(
			`import InteractiveCounter from '../../components/InteractiveCounter.tsui';

<InteractiveCounter />

<InteractiveCounter />
`,
			'/project/pages/docs/[...slug].mdx',
		);

		expect(code).toContain('{"kind":"component","componentIndex":0}');
		expect(code).toContain('{"kind":"component","componentIndex":1}');
		expect(code).toContain('"m0:"');
		expect(code).toContain('"m1:"');
	});

	it('passes literal-safe MDX props to TSUI components', async () => {
		const code = await transformMdxRoute(
			`import Callout from '../../components/Callout.tsui';

<Callout title="Docs" featured count={2} tone={"info"} />
`,
			'/project/pages/docs/[...slug].mdx',
		);

		expect(code).toContain(
			`renderMdxChild(marklessMdxChildren, Callout, { "title": "Docs", "featured": true, "count": 2, "tone": "info" }`,
		);
		expect(code).toContain(
			`props: { "title": "Docs", "featured": true, "count": 2, "tone": "info" }`,
		);
	});

	it('passes static MDX children as rendered HTML with their element tags', async () => {
		const code = await transformMdxRoute(
			`import Callout from '../../components/Callout.tsui';

<Callout title="Docs">
Nested **copy**.
</Callout>
`,
			'/project/pages/docs/[...slug].mdx',
		);

		expect(code).toContain(`"children": "<p>Nested <strong>copy</strong>.</p>"`);
		expect(code).toContain(`childrenElementTags: ["p","strong"]`);
	});

	it('names no children element tags for a component placed without children', async () => {
		const code = await transformMdxRoute(
			`import Callout from '../../components/Callout.tsui';\n\n<Callout title="Docs" />\n`,
			'/project/pages/docs/bare.mdx',
		);

		expect(code).not.toContain('childrenElementTags');
	});

	it('lowers literal-safe inline MDX expressions into escaped static HTML', async () => {
		const code = await transformMdxRoute(
			`# {"Docs"}

Count: {2}
`,
			'/project/pages/docs.mdx',
		);

		expect(code).toContain('<h1>Docs</h1>');
		expect(code).toContain('<p>Count: 2</p>');
	});

	it('renders nothing for an MDX comment expression', async () => {
		const code = await transformMdxRoute(
			`## Requirements {/* #requirements */}

{/* a note to editors */}

Text
`,
			'/project/pages/docs.mdx',
		);

		expect(code).toContain('<h2>Requirements </h2>');
		expect(code).toContain('<p>Text</p>');
		expect(code).not.toContain('editors');
	});

	it('renders lowercase JSX tags as static HTML elements with their literal attributes', async () => {
		const code = await transformMdxRoute(
			`import Callout from '../../components/Callout.tsui';

<details class="admonition" open>
<summary>More</summary>

Hidden **copy** and <kbd data-key={"c"}>Ctrl</kbd>.

</details>

<Callout title="Docs">
<div className="tip" hidden={false} tabIndex={0}>Tip</div>
</Callout>
`,
			'/project/pages/docs/[...slug].mdx',
		);

		expect(code).toContain(
			'<details class=\\"admonition\\" open><summary>More</summary><p>Hidden <strong>copy</strong> and <kbd data-key=\\"c\\">Ctrl</kbd>.</p></details>',
		);
		expect(code).toContain(`"children": "<div class=\\"tip\\" tabindex=\\"0\\">Tip</div>"`);
	});

	it.each([
		['prefetch={false}', ' data-markless-router-prefetch=\\"none\\"'],
		['prefetch="intent"', ' data-markless-router-prefetch=\\"intent\\"'],
		['prefetch="viewport"', ' data-markless-router-prefetch=\\"viewport\\"'],
		['prefetch', ''],
		['prefetch={true}', ''],
	])('lowers %s on a link the way a .tsui file does', async (written, attribute) => {
		const code = await transformMdxRoute(
			`Leave with <a href="/logout" target="_top" ${written}>Log out</a> now.`,
			'/project/pages/account.mdx',
		);
		const opening = /<a [^>]*>/.exec(code)?.[0] ?? '';
		expect(opening).toContain('href=\\"/logout\\"');
		expect(opening).toContain('target=\\"_top\\"');
		expect(opening.match(/ [\w-]*prefetch[^ >]*/g)?.join('') ?? '').toBe(attribute);
	});

	it('hands prefetch={false} to a component as the prop and as the attribute its <a> needs', async () => {
		const code = await transformMdxRoute(
			`import SignOut from '../components/sign-out.tsui';

<SignOut href="/logout" prefetch={false} />
`,
			'/project/pages/account.mdx',
		);
		expect(code).toContain('"prefetch": false');
		expect(code).toContain('"data-markless-router-prefetch": "none"');
	});

	it('says to write the finished address when a link has params', async () => {
		await expect(
			transformMdxRoute(
				`<a href="/tags/[tag]" params={{ tag: 'green' }}>Green</a>`,
				'/project/pages/tags.mdx',
			),
		).rejects.toThrow('write the finished address in `href` on `<a>`');
	});

	it('still rejects an imported component nested inside a lowercase tag', async () => {
		await expect(
			transformMdxRoute(
				`import Callout from '../../components/Callout.tsui';

<div>
<Callout title="Docs" />
</div>
`,
				'/project/pages/docs/[...slug].mdx',
			),
		).rejects.toThrow(
			'put `<Callout>` on a line of its own, outside every other element and component. An .mdx page can show a component only there. (/project/pages/docs/[...slug].mdx:4:1)',
		);
	});

	it('rejects MDX spread attributes because Markless cannot preserve their scope safely', async () => {
		await expect(
			transformMdxRoute(
				`import Callout from '../../components/Callout.tsui';

<Callout {...props} />
`,
				'/project/pages/docs/[...slug].mdx',
			),
		).rejects.toThrow(
			'write each attribute of `<Callout>` out instead of `{...props}`. An .mdx page does not run JavaScript, so it cannot know what is in there. (/project/pages/docs/[...slug].mdx:3:1)',
		);
	});

	it('rejects non-literal MDX expressions instead of executing route JavaScript', async () => {
		await expect(
			transformMdxRoute(
				`import Callout from '../../components/Callout.tsui';

<Callout count={props.count} />
`,
				'/project/pages/docs/[...slug].mdx',
			),
		).rejects.toThrow(
			/write a plain value instead of `count=\{props\.count\}`: .* \(\/project\/pages\/docs\/\[\.\.\.slug\]\.mdx:3:1\)$/,
		);
	});

	it('diagnoses non-.tsui MDX component imports explicitly', async () => {
		await expect(
			transformMdxRoute(
				`import Callout from '../../components/Callout.ts';

<Callout />
`,
				'/project/pages/docs/[...slug].mdx',
			),
		).rejects.toThrow(
			/import a \.tsui component instead of `\.\.\/\.\.\/components\/Callout\.ts`\. .* \(\/project\/pages\/docs\/\[\.\.\.slug\]\.mdx:1:1\)$/,
		);
	});

	it.each([
		['# Crème\n\n{1 +}\n', 'could not read /pages/notes.mdx:3:5: Could not parse expression'],
		['# Hi\n\n<div>\n\nopen\n', 'could not read /pages/notes.mdx:3:1: Expected a closing tag for `<div>`'],
		["# Hi\n\nimport { x from './x.tsui';\n", 'could not parse the import at /pages/notes.mdx:3:1.'],
	])('names the file, line and column of what does not parse in %j', async (source, message) => {
		await expect(transformMdxRoute(source, '/pages/notes.mdx?markless-route')).rejects.toThrow(message);
	});

	const box = "import Box from './Box.tsui';\n";
	it.each([
		['# é\n\n<Nav />\n', "import `Nav` at the top of the page, for example `import Nav from '../components/Nav.tsui';`", '3:1'],
		['é <Nav /> here\n', 'import `Nav` at the top of the page', '1:3'],
		['---\ntitle: é\n---\n\n# Hé {name}\n', 'write a plain value instead of `{name}`', '5:6'],
		[`${box}\n<Box title={'Gui' + 'de'} />\n`, "write a plain value instead of `title={'Gui' + 'de'}`", '3:1'],
		['{[1].map((x) =>\n\tx)}\n', 'write a plain value instead of this expression', '1:1'],
		[`${box}import { state } from '@markless/core';\n`, 'import a .tsui component instead of `@markless/core`. An .mdx page can import nothing else', '2:1'],
		[`import É from './É.tsui';\nexport const count = 0;\n`, 'move this code into a .tsui component and import that', '2:1'],
		[`# Hi\n\n${box}import { Nav } from './Nav.tsui';\n`, "Write `import Nav from './Nav.tsui';`", '4:1'],
		['Hi\n\n<>\n\ntext\n\n</>\n', 'remove `<>` and `</>`', '3:1'],
		['<Docs.Nav />\n', 'put `<Docs.Nav>` in a .tsui component and import that', '1:1'],
		["<p style={{ color: 'red' }}>x</p>\n", 'give `style` on `<p>` text, a number, `true` or `false`', '1:1'],
	])('says what to write, and where, for %j', async (source, advice, place) => {
		const refused = transformMdxRoute(source, '/pages/notes.mdx?markless-route');
		await expect(refused).rejects.toThrow(advice);
		await expect(refused).rejects.toThrow(`/pages/notes.mdx:${place}`);
	});

	it('tells the author the default import to write for a named .tsui import', async () => {
		await expect(
			transformMdxRoute(
				`import { Sidebar as DocsNav } from '../../components/docs/Sidebar.tsui';

<DocsNav />
`,
				'/project/pages/docs/[...slug].mdx',
			),
		).rejects.toThrow(
			"Write `import DocsNav from '../../components/docs/Sidebar.tsui';` and make Sidebar the file's `export default`",
		);
	});

	it('tells the author to split a .tsui import that names more than one binding', async () => {
		await expect(
			transformMdxRoute(
				`import Callout, { tones } from '../../components/Callout.tsui';

<Callout />
`,
				'/project/pages/docs/[...slug].mdx',
			),
		).rejects.toThrow("Write `import Callout from '../../components/Callout.tsui';` alone");
	});
});
