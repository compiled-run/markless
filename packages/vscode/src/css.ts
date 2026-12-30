import * as vscode from 'vscode';
import {
	type ColorInformation,
	type CompletionItem,
	type CompletionSettings,
	type Diagnostic,
	type DocumentSymbol,
	getCSSLanguageService,
	getDefaultCSSDataProvider,
	type Hover,
	InsertTextFormat,
	type IValueData,
	type LanguageSettings,
	type MarkupContent,
	type Range,
	TextDocument,
	type TextEdit,
} from 'vscode-css-languageservice';
import {
	getNodeAtOffset,
	type Node,
	NodeType,
} from 'vscode-css-languageservice/lib/esm/parser/cssNodes.js';
import type { ClassName, Markup, Span } from './markup.ts';

const service = getCSSLanguageService();
const properties = new Map(
	getDefaultCSSDataProvider()
		.provideProperties()
		.map((property) => [property.name, property]),
);

/** A file with everything but its CSS blanked out, so a place in it is the same place in the file. */
type Sheet = { readonly document: TextDocument; readonly tree: Node };

/** The CSS of one version of a .tsui file. */
export class Styles {
	readonly #uri: vscode.Uri;
	readonly #markup: Markup;
	readonly #text: string;
	readonly #all: Sheet;

	constructor(uri: vscode.Uri, text: string, markup: Markup) {
		this.#uri = uri;
		this.#markup = markup;
		this.#text = text;
		this.#all = this.#sheet(markup.sheets);
	}

	hover(position: vscode.Position): vscode.Hover | undefined {
		const offset = this.#all.document.offsetAt(position);
		const used = at(this.#markup.classes, offset);
		if (used) return this.#classHover(used);
		if (!at(this.#markup.sheets, offset)) return;
		return this.#valueHover(offset) ?? toHover(service.doHover(this.#all.document, position, this.#all.tree));
	}

	complete(position: vscode.Position): vscode.CompletionList | undefined {
		const offset = this.#all.document.offsetAt(position);
		const text = at(this.#markup.classTexts, offset);
		if (text) return this.#completeClass(text, offset);
		if (!at(this.#markup.sheets, offset)) return;
		const settings: CompletionSettings = {
			triggerPropertyValueCompletion: true,
			completePropertyWithSemicolon: true,
			...this.#settings().completion,
		};
		const list = service.doComplete(this.#all.document, position, this.#all.tree, settings);
		return new vscode.CompletionList(list.items.map(toCompletion), list.isIncomplete);
	}

	definition(position: vscode.Position): vscode.LocationLink[] | undefined {
		const offset = this.#all.document.offsetAt(position);
		const used = at(this.#markup.classes, offset);
		if (used)
			return this.#selectorsOf(used).map((node) => {
				const rule = ruleOf(node);
				return {
					originSelectionRange: this.#range(used.start, used.end),
					targetUri: this.#uri,
					targetRange: this.#range(rule.offset, rule.end),
					targetSelectionRange: this.#range(node.offset, node.end),
				};
			});
		if (!at(this.#markup.sheets, offset)) return;
		const selector = this.#classSelectorAt(offset);
		if (selector) {
			const range = this.#range(selector.offset, selector.end);
			return [{ targetUri: this.#uri, targetRange: range }];
		}
		const found = service.findDefinition(this.#all.document, position, this.#all.tree);
		return found ? [{ targetUri: this.#uri, targetRange: toRange(found.range) }] : undefined;
	}

	references(position: vscode.Position): vscode.Location[] | undefined {
		const offset = this.#all.document.offsetAt(position);
		const selector = this.#classSelectorAt(offset);
		const sheet = at(this.#markup.sheets, offset);
		const named =
			at(this.#markup.classes, offset) ??
			(selector && sheet && { name: classNameOf(selector), component: sheet.component });
		if (named)
			return [
				...this.#selectorsOf(named).map((node) => this.#range(node.offset, node.end)),
				...this.#markup.classes
					.filter(({ name, component }) => name === named.name && component === named.component)
					.map(({ start, end }) => this.#range(start, end)),
			].map((range) => new vscode.Location(this.#uri, range));
		if (!sheet) return;
		return service
			.findReferences(this.#all.document, position, this.#all.tree)
			.map(({ range }) => new vscode.Location(this.#uri, toRange(range)));
	}

	symbols(): vscode.DocumentSymbol[] {
		return service
			.findDocumentSymbols2(this.#all.document, this.#all.tree)
			.map(toSymbol);
	}

	colors(): vscode.ColorInformation[] {
		return service
			.findDocumentColors(this.#all.document, this.#all.tree)
			.map(
				({ range, color }: ColorInformation) =>
					new vscode.ColorInformation(
						toRange(range),
						new vscode.Color(color.red, color.green, color.blue, color.alpha),
					),
			);
	}

	colorPresentations(color: vscode.Color, range: vscode.Range): vscode.ColorPresentation[] {
		return service
			.getColorPresentations(this.#all.document, this.#all.tree, color, range)
			.map(({ label, textEdit }) => {
				const presentation = new vscode.ColorPresentation(label);
				if (textEdit) presentation.textEdit = toEdit(textEdit);
				return presentation;
			});
	}

	/** The problems of each `<style>` on its own, so a block left open in one is no problem of the next. */
	problems(): ReadonlyArray<{ readonly sheet: vscode.Range; readonly problems: vscode.Diagnostic[] }> {
		return this.#markup.sheets.map((span) => {
			const { document, tree } = this.#sheet([span]);
			return {
				sheet: this.#range(span.start, span.end),
				problems: service.doValidation(document, tree, this.#settings()).map(toDiagnostic),
			};
		});
	}

	#settings(): LanguageSettings {
		return vscode.workspace.getConfiguration('css', this.#uri) as LanguageSettings;
	}

	#sheet(spans: readonly Span[]): Sheet {
		let text = '';
		for (const { start, end } of [...spans].sort((a, b) => a.start - b.start))
			text += blank(this.#text.slice(text.length, start)) + this.#text.slice(start, end);
		text += blank(this.#text.slice(text.length));
		const document = TextDocument.create(this.#uri.toString(), 'css', 0, text);
		return { document, tree: service.parseStylesheet(document) as Node };
	}

	#range(start: number, end: number): vscode.Range {
		const { document } = this.#all;
		return toRange({ start: document.positionAt(start), end: document.positionAt(end) });
	}

	/** Each `.name` in the styles of a component. */
	#classSelectors(component: number): Node[] {
		const found: Node[] = [];
		this.#all.tree.accept((node) => {
			if (node.type === NodeType.ClassSelector) {
				if (at(this.#markup.sheets, node.offset)?.component === component) found.push(node);
				return false;
			}
			return true;
		});
		return found;
	}

	#selectorsOf({ name, component }: Pick<ClassName, 'name' | 'component'>): Node[] {
		return this.#classSelectors(component).filter((node) => classNameOf(node) === name);
	}

	#classSelectorAt(offset: number): Node | undefined {
		for (let node = getNodeAtOffset(this.#all.tree, offset); node; node = node.parent)
			if (node.type === NodeType.ClassSelector) return node;
		return;
	}

	#classHover(used: ClassName): vscode.Hover | undefined {
		const rules = new Set(this.#selectorsOf(used).map(ruleOf));
		if (rules.size === 0) return;
		const css = [...rules].map((rule) => this.#ruleText(rule)).join('\n\n');
		return new vscode.Hover(
			new vscode.MarkdownString().appendCodeblock(css, 'css'),
			this.#range(used.start, used.end),
		);
	}

	/** A rule as it is written, inside the rules and conditions around it. */
	#ruleText(rule: Node): string {
		let text = outdent(this.#text, rule.offset, rule.end);
		for (let node = rule; node.parent; node = node.parent) {
			if (node.type !== NodeType.Declarations) continue;
			const head = this.#text.slice(node.parent.offset, node.offset).trim();
			text = `${head} {\n${text.replace(/^(?=.)/gm, '\t')}\n}`;
		}
		return text;
	}

	/** What a value or a variable is; the service itself tells only what the property is. */
	#valueHover(offset: number): vscode.Hover | undefined {
		const node = getNodeAtOffset(this.#all.tree, offset);
		if (node?.type !== NodeType.Identifier) return;
		const name = node.getText();
		const range = this.#range(node.offset, node.end);
		if (name.startsWith('--')) {
			const values: string[] = [];
			this.#all.tree.accept((declared) => {
				if (declared.type !== NodeType.CustomPropertyDeclaration) return true;
				const text = declared.getText();
				if (text.slice(0, text.indexOf(':')).trim() === name) values.push(`${text};`);
				return false;
			});
			if (values.length === 0) return;
			return new vscode.Hover(new vscode.MarkdownString().appendCodeblock(values.join('\n'), 'css'), range);
		}
		let inValue = false;
		for (let parent = node.parent; parent; parent = parent.parent) {
			if (parent.type === NodeType.Term) inValue = true;
			if (parent.type !== NodeType.Declaration) continue;
			if (!inValue) return;
			const property = parent.getText().slice(0, parent.getText().indexOf(':')).trim();
			const value = properties.get(property)?.values?.find((known) => known.name === name);
			return value?.description ? new vscode.Hover(valueText(value), range) : undefined;
		}
		return;
	}

	#completeClass(text: Span, offset: number): vscode.CompletionList {
		const typed = this.#markup.classes.find(({ start, end }) => start <= offset && offset <= end);
		const range = typed ? this.#range(typed.start, typed.end) : this.#range(offset, offset);
		const names = new Map<string, Node>();
		for (const node of this.#classSelectors(text.component))
			if (!names.has(classNameOf(node))) names.set(classNameOf(node), node);
		return new vscode.CompletionList(
			[...names].map(([name, node]) => {
				const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Class);
				item.range = range;
				item.documentation = new vscode.MarkdownString().appendCodeblock(
					this.#ruleText(ruleOf(node)),
					'css',
				);
				return item;
			}),
		);
	}
}

function at<T extends Span>(spans: readonly T[], offset: number): T | undefined {
	return spans.find(({ start, end }) => start <= offset && offset <= end);
}

const blank = (text: string) => text.replace(/[^\r\n]/g, ' ');

function ruleOf(node: Node): Node {
	let rule = node;
	while (rule.parent && rule.type !== NodeType.Ruleset) rule = rule.parent;
	return rule;
}

/** The name a class selector stands for: `.w-1\/2` is `w-1/2`. */
function classNameOf(selector: Node): string {
	return selector
		.getText()
		.slice(1)
		.replace(/\\(?:([\da-f]{1,6})\s?|(.))/gi, (_, code: string | undefined, char: string) =>
			code ? String.fromCodePoint(Number.parseInt(code, 16)) : char,
		);
}

function outdent(text: string, start: number, end: number): string {
	const lineStart = text.lastIndexOf('\n', start - 1) + 1;
	const indent = /^[\t ]*/.exec(text.slice(lineStart, start))![0];
	return text
		.slice(start, end)
		.split('\n')
		.map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
		.join('\n');
}

function valueText({ description }: IValueData): vscode.MarkdownString {
	return new vscode.MarkdownString(typeof description === 'string' ? description : description?.value);
}

function toRange({ start, end }: Range): vscode.Range {
	return new vscode.Range(start.line, start.character, end.line, end.character);
}

function toEdit({ range, newText }: TextEdit): vscode.TextEdit {
	return new vscode.TextEdit(toRange(range), newText);
}

function toMarkdown(text: string | MarkupContent): vscode.MarkdownString | string {
	return typeof text === 'string' ? text : new vscode.MarkdownString(text.value);
}

function toHover(hover: Hover | null): vscode.Hover | undefined {
	if (!hover) return;
	const contents = (Array.isArray(hover.contents) ? hover.contents : [hover.contents]).map((content) =>
		typeof content === 'object' && 'language' in content
			? new vscode.MarkdownString().appendCodeblock(content.value, content.language)
			: new vscode.MarkdownString(typeof content === 'string' ? content : content.value),
	);
	return new vscode.Hover(contents, hover.range && toRange(hover.range));
}

function toCompletion(from: CompletionItem): vscode.CompletionItem {
	const item = new vscode.CompletionItem(from.label);
	// The protocol counts the kinds from one, VS Code from zero.
	if (from.kind) item.kind = from.kind - 1;
	if (from.detail) item.detail = from.detail;
	if (from.documentation) item.documentation = toMarkdown(from.documentation);
	if (from.sortText) item.sortText = from.sortText;
	if (from.filterText) item.filterText = from.filterText;
	if (from.tags) item.tags = from.tags;
	if (from.command)
		item.command = { title: from.command.title, command: from.command.command };
	const edit = from.textEdit;
	const text = edit?.newText ?? from.insertText ?? from.label;
	item.insertText =
		from.insertTextFormat === InsertTextFormat.Snippet ? new vscode.SnippetString(text) : text;
	if (edit) item.range = toRange('range' in edit ? edit.range : edit.replace);
	return item;
}

function toSymbol(from: DocumentSymbol): vscode.DocumentSymbol {
	const symbol = new vscode.DocumentSymbol(
		from.name,
		from.detail ?? '',
		from.kind - 1,
		toRange(from.range),
		toRange(from.selectionRange),
	);
	symbol.children = (from.children ?? []).map(toSymbol);
	return symbol;
}

function toDiagnostic({ range, message, severity, code }: Diagnostic): vscode.Diagnostic {
	const problem = new vscode.Diagnostic(toRange(range), message, severity ? severity - 1 : undefined);
	problem.source = 'css';
	if (code !== undefined) problem.code = code;
	return problem;
}
