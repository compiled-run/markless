import assert from 'node:assert/strict';
import Module from 'node:module';
import { join, resolve } from 'node:path';
import * as vscode from 'vscode';

const fixture = join(import.meta.dirname, 'fixture');
const pageMeta = resolve(import.meta.dirname, '../../../../website/components/page-meta.tsui');
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const openFile = async (path: string) => {
	const document = await vscode.workspace.openTextDocument(path);
	const editor = await vscode.window.showTextDocument(document);
	return { document, editor };
};
/** Where `word` starts in the first text that holds `around`, and one character in. */
const placeOf = (document: vscode.TextDocument, around: string, word = around) => {
	const start = document.getText().indexOf(around);
	assert.ok(start >= 0, `${around} is not in the file`);
	return document.positionAt(start + around.indexOf(word) + 1);
};
export const hoverAt = async (document: vscode.TextDocument, position: vscode.Position) => {
	const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
		'vscode.executeHoverProvider',
		document.uri,
		position,
	);
	return hovers.map(({ contents }) =>
		contents
			.map((content) => (typeof content === 'string' ? content : content.value))
			.join('\n'),
	);
};
const labelOf = ({ label }: vscode.CompletionItem) =>
	typeof label === 'string' ? label : label.label;
const labelsAt = async (document: vscode.TextDocument, position: vscode.Position) => {
	const { items } = await vscode.commands.executeCommand<vscode.CompletionList>(
		'vscode.executeCompletionItemProvider',
		document.uri,
		position,
	);
	return items.map(labelOf);
};
const definitionsAt = async (document: vscode.TextDocument, position: vscode.Position) => {
	const found = await vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>(
		'vscode.executeDefinitionProvider',
		document.uri,
		position,
	);
	return found.map((place) => {
		const range =
			'range' in place ? place.range : (place.targetSelectionRange ?? place.targetRange);
		return `${range.start.line + 1} ${document.getText(range)}`;
	});
};
const referencesAt = async (document: vscode.TextDocument, position: vscode.Position) => {
	const found = await vscode.commands.executeCommand<vscode.Location[]>(
		'vscode.executeReferenceProvider',
		document.uri,
		position,
	);
	return found
		.map(({ range }) => `${range.start.line + 1} ${document.getText(range)}`)
		.sort((a, b) => Number.parseInt(a) - Number.parseInt(b));
};
export const problemsOf = async (document: vscode.TextDocument, settled = 1500) => {
	await wait(settled);
	return vscode.languages
		.getDiagnostics(document.uri)
		.map(({ message, range }) => `${range.start.line + 1} ${message}`);
};
const cssServiceLoaded = () =>
	Object.keys((Module as unknown as { _cache: object })._cache).some((path) =>
		path.endsWith('css.cjs'),
	);

export const styleChecks: Record<string, () => Promise<void>> = {
	async 'the CSS service loads with the first <style>'() {
		const { document } = await openFile(join(fixture, 'Counter.tsui'));
		assert.deepEqual(await hoverAt(document, new vscode.Position(0, 0)), []);
		await wait(1000);
		assert.equal(cssServiceLoaded(), false);
		const card = await openFile(join(fixture, 'Card.tsui'));
		await hoverAt(card.document, placeOf(card.document, 'display'));
		assert.equal(cssServiceLoaded(), true);
	},
	async 'a property, a value, a variable and a selector have a hover'() {
		const { document } = await openFile(join(fixture, 'Card.tsui'));
		for (const [place, word, expected] of [
			['display: flex', 'display', /MDN Reference/],
			['display: flex', 'flex', /flex/],
			['var(--accent)', '--accent', /--accent: #6f5fb8;/],
			['.card {', '.card', /<element class="card">/],
			[
				'(width > 40rem) {\n\t\t\t\t.title',
				'.title',
				/@media[^]*<element class="title is-open">/,
			],
		] as const) {
			const hovers = await hoverAt(document, placeOf(document, place, word));
			assert.equal(hovers.length, 1, word);
			assert.match(hovers[0]!, expected);
		}
	},
	async 'properties, values and variables complete'() {
		const { document } = await openFile(join(fixture, 'Card.tsui'));
		const properties = await labelsAt(document, placeOf(document, 'display'));
		assert.ok(properties.includes('display') && properties.includes('anchor-name'));
		assert.equal(properties.filter((label) => label === 'display').length, 1);
		assert.ok((await labelsAt(document, placeOf(document, 'flex;'))).includes('grid'));
		assert.ok(
			(await labelsAt(document, placeOf(document, 'var(--accent)', '-accent'))).includes(
				'--accent',
			),
		);
	},
	async 'colours have a swatch and other ways to write them'() {
		const { document } = await openFile(join(fixture, 'Card.tsui'));
		const colors = await vscode.commands.executeCommand<vscode.ColorInformation[]>(
			'vscode.executeDocumentColorProvider',
			document.uri,
		);
		assert.deepEqual(
			colors.map(({ range }) => document.getText(range)),
			['#6f5fb8', 'rebeccapurple', 'red'],
		);
		const [accent] = colors;
		const presentations = await vscode.commands.executeCommand<vscode.ColorPresentation[]>(
			'vscode.executeColorPresentationProvider',
			accent!.color,
			{ uri: document.uri, range: accent!.range },
		);
		assert.ok(presentations.some(({ label }) => label === 'rgb(111, 95, 184)'));
	},
	async 'a wrong property is underlined, and :global and a style in {} are not'() {
		const { document } = await openFile(join(fixture, 'Card.tsui'));
		assert.deepEqual(await problemsOf(document), ["23 Unknown property: 'colr'"]);
	},
	async 'a variable and a class lead to where they are written and used'() {
		const { document } = await openFile(join(fixture, 'Card.tsui'));
		const variable = placeOf(document, 'var(--accent)', '--accent');
		assert.deepEqual(await definitionsAt(document, variable), ['7 --accent']);
		assert.deepEqual(await referencesAt(document, variable), [
			'7 --accent',
			'9 --accent',
			'18 --accent',
		]);
		const used = ['3 title', '3 title', '11 .title', '17 .title'];
		assert.deepEqual(await referencesAt(document, placeOf(document, '.title {')), used);
		assert.deepEqual(
			await referencesAt(document, placeOf(document, "'title is-open'", 'title')),
			used,
		);
	},
	async 'a class name shows, finds and completes the rules of its own component'() {
		const { document } = await openFile(join(fixture, 'Card.tsui'));
		const card = placeOf(document, "'title is-open'", 'title');
		const [hover, ...others] = await hoverAt(document, card);
		assert.equal(others.length, 0);
		assert.match(hover!, /\.card \{\n\t& \.title \{\n\t\tcolor: rebeccapurple;\n\t\}\n\}/);
		assert.match(hover!, /@media \(width > 40rem\) \{\n\t\.title\.is-open \{/);
		assert.doesNotMatch(hover!, /font-weight/);
		assert.deepEqual(await definitionsAt(document, card), ['11 .title', '17 .title']);
		const badge = placeOf(document, '<b class="title"', 'title');
		assert.match((await hoverAt(document, badge)).join(), /font-weight: 700/);
		assert.deepEqual(await definitionsAt(document, badge), ['32 .title']);
		const labels = await labelsAt(document, placeOf(document, '"card"', 'card'));
		assert.deepEqual(
			['card', 'title', 'is-open', 'note', 'outside'].filter(
				(name) => !labels.includes(name),
			),
			[],
		);
		// A string the class is compared with is no class.
		assert.deepEqual(await hoverAt(document, placeOf(document, "=== 'badge'", 'badge')), []);
	},
	async 'style help goes on while the CSS or the file is half typed'() {
		const source = (css: string, after = '') =>
			`export function App() @{\n\t<p class="a">\n\t\t<style>\n\t\t\t.a { ${css}\n\t\t</style>\n\t</p>${after}\n}\n`;
		for (const [css, after, place, expected] of [
			['colo', '', 'colo', 'color'],
			['display: ', '', 'display: ', 'grid'],
			['--x: 1px; width: var(--', '', 'var(--', '--x'],
			['colo', '\n\t<b', 'colo', 'color'],
		] as const) {
			const document = await vscode.workspace.openTextDocument({
				language: 'tsui',
				content: source(css, after),
			});
			await vscode.window.showTextDocument(document);
			const offset = document.getText().indexOf(place) + place.length;
			const labels = await labelsAt(document, document.positionAt(offset));
			assert.ok(labels.includes(expected), `${place} lists ${labels.slice(0, 5).join()}`);
		}
		// Broken past repair, the file is read as it was before.
		const document = await vscode.workspace.openTextDocument({
			language: 'tsui',
			content: source('color: red; }'),
		});
		const editor = await vscode.window.showTextDocument(document);
		assert.match((await hoverAt(document, placeOf(document, '"a"', 'a'))).join(), /color: red/);
		await editor.edit((edit) => edit.insert(new vscode.Position(0, 0), 'const = ) ) ;\n'));
		assert.match((await hoverAt(document, placeOf(document, '"a"', 'a'))).join(), /color: red/);
		assert.equal((await hoverAt(document, placeOf(document, 'color: red'))).length, 1);
	},
	async 'a property typed in a style is picked from the list'() {
		const { document, editor } = await openFile(join(fixture, 'Card.tsui'));
		const before = document.getText();
		const end = document.positionAt(before.indexOf('display: flex;') + 'display: flex;'.length);
		editor.selection = new vscode.Selection(end, end);
		for (const char of '\ngrid-auto-fl')
			await vscode.commands.executeCommand('type', { text: char });
		await wait(1500);
		await vscode.commands.executeCommand('acceptSelectedSuggestion');
		await wait(300);
		assert.match(document.getText(), /grid-auto-flow: /);
		await vscode.commands.executeCommand('workbench.action.files.revert');
		assert.equal(document.getText(), before);
	},
	async 'the outline lists the rules'() {
		const { document } = await openFile(join(fixture, 'Card.tsui'));
		const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
			'vscode.executeDocumentSymbolProvider',
			document.uri,
		);
		assert.deepEqual(
			symbols.map(({ name }) => name),
			['.card', '@media (width > 40rem)', ':global(.outside) .note', '.title'],
		);
	},
	async 'Emmet expands in elements and stays out of the script'() {
		const inside = (script: string, markup: string) =>
			`export function App() @{\n\t${script}\n\t<main>\n\t\t${markup}\n\t</main>\n}\n`;
		const expand = async (content: string, typed: string) => {
			const document = await vscode.workspace.openTextDocument({ language: 'tsui', content });
			await vscode.window.showTextDocument(document);
			const { items } = await vscode.commands.executeCommand<vscode.CompletionList>(
				'vscode.executeCompletionItemProvider',
				document.uri,
				document.positionAt(content.indexOf(typed) + typed.length),
			);
			return items.filter(({ detail }) => detail === 'Emmet Abbreviation').map(labelOf);
		};
		assert.deepEqual(await expand(inside('', 'ul>li*2'), 'ul>li*2'), ['ul>li*2']);
		for (const script of ['let n = state', 'items'])
			assert.deepEqual(await expand(inside(script, ''), script), [], script);
	},
	async 'the styles of a page of the website are read'() {
		const { document } = await openFile(pageMeta);
		assert.match(
			(await hoverAt(document, placeOf(document, 'display: flex'))).join(),
			/MDN Reference/,
		);
		const used = placeOf(document, 'class="page-meta"', 'page-meta');
		assert.match((await hoverAt(document, used)).join(), /\.page-meta \{\n\tdisplay: flex;/);
		assert.equal((await definitionsAt(document, used))[0], '24 .page-meta');
		assert.ok((await labelsAt(document, used)).includes('page-meta-assume-link'));
		assert.deepEqual(await problemsOf(document), []);
	},
};

/** Beside TypeScript 7 and the compiler of the project. */
export const styleTypeChecks: Record<string, () => Promise<void>> = {
	async 'TypeScript lists the components and renames both tags, and Emmet leaves code alone'() {
		const folder = vscode.workspace.workspaceFolders![0]!.uri.fsPath;
		const { document } = await openFile(join(folder, 'src/Sorted.tsui'));
		let symbols: vscode.DocumentSymbol[] = [];
		for (let tries = 0; tries < 60 && !symbols.some(({ name }) => name === 'Sorted'); tries++) {
			await wait(500);
			symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
				'vscode.executeDocumentSymbolProvider',
				document.uri,
			);
		}
		assert.ok(symbols.some(({ name }) => name === 'Sorted'));
		assert.ok(symbols.some(({ name }) => name === '.sorted'));
		const editor = await vscode.window.showTextDocument(document);
		// Emmet takes `both.length` for an element with a class, and Enter must leave the code as it is.
		const end = document.positionAt(
			document.getText().indexOf('element];') + 'element];'.length,
		);
		editor.selection = new vscode.Selection(end, end);
		for (const line of ['\nboth.length', '\nlet a = both;', '\na']) {
			for (const char of line) await vscode.commands.executeCommand('type', { text: char });
			await wait(1500);
		}
		await vscode.commands.executeCommand('type', { text: '\n' });
		assert.match(document.getText(), /element\];\n\tboth\.length\n\tlet a = both;\n\ta\n\t\n/);
		await vscode.commands.executeCommand('workbench.action.files.revert');
		const settings = vscode.workspace.getConfiguration('editor');
		await settings.update('linkedEditing', true, vscode.ConfigurationTarget.Global);
		const tag = document.positionAt(document.getText().indexOf('<p') + 2);
		editor.selection = new vscode.Selection(tag, tag);
		await wait(2000);
		for (const char of 're') await vscode.commands.executeCommand('type', { text: char });
		await wait(1000);
		assert.match(document.getText(), /<pre class="sorted">text<\/pre>/);
		await vscode.commands.executeCommand('workbench.action.files.revert');
	},
	async 'TypeScript answers in the script and CSS in the style, once each'() {
		const folder = vscode.workspace.workspaceFolders![0]!.uri.fsPath;
		const { document, editor } = await openFile(join(folder, 'src/Card.tsui'));
		const tone = placeOf(document, "tone === 'badge'", 'tone');
		let hovers: string[] = [];
		for (let tries = 0; tries < 60 && !hovers.length; tries++) {
			await wait(500);
			hovers = await hoverAt(document, tone);
		}
		assert.equal(hovers.length, 1);
		assert.match(hovers[0]!, /tone: string/);
		const property = await hoverAt(document, placeOf(document, 'display: flex'));
		assert.equal(property.length, 1);
		assert.match(property[0]!, /MDN Reference/);
		assert.match(
			(await hoverAt(document, placeOf(document, "'title is-open'", 'title'))).join(),
			/rebeccapurple/,
		);
		const labels = await labelsAt(document, placeOf(document, 'display'));
		assert.equal(labels.filter((label) => label === 'display').length, 1);
		assert.equal(labels.includes('tone'), false);
		assert.ok((await labelsAt(document, tone)).includes('tone'));
		assert.deepEqual(
			(await problemsOf(document)).filter((problem) =>
				/^(?:2[0-9]|[6-9]|1[0-9]) /.test(problem),
			),
			["23 Unknown property: 'colr'"],
		);
		// One mistake in the CSS, which the compiler reports too, is one error.
		const place = document.positionAt(
			document.getText().indexOf('display: flex;') + 'display:'.length,
		);
		await editor.edit((edit) => edit.delete(new vscode.Range(place, place.translate(0, 5))));
		const errors = (await problemsOf(document, 4000)).filter((problem) =>
			problem.startsWith('8 '),
		);
		assert.equal(errors.length, 1, errors.join('\n'));
		await vscode.commands.executeCommand('workbench.action.files.revert');
	},
};
