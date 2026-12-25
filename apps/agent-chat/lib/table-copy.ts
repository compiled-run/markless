// A table of an answer for the clipboard, written by T3 Code's own serializers.
import { serializeTableElementForChat, serializeTableElementToCsv, serializeTableElementToHtml, serializeTableElementToMarkdown } from '@t3tools/shared/markdownClipboard';
import { copyText } from './copy-text.ts';
import type { MarkdownBlock, MarkdownRun } from './markdown.ts';

export type TableFormat = 'markdown' | 'csv' | 'html' | 'chat';

function runNode(run: MarkdownRun): Node {
	let node: Node = document.createTextNode(run.text);
	const wrap = (tag: string) => {
		const outer = document.createElement(tag);
		outer.append(node);
		node = outer;
		return outer;
	};
	if (run.code) wrap('code');
	if (run.struck) wrap('del');
	if (run.italic) wrap('em');
	if (run.bold) wrap('strong');
	if (run.href) wrap('a').setAttribute('href', run.href);
	return node;
}

function tableOf({ head, rows }: MarkdownBlock): HTMLTableElement {
	const table = document.createElement('table');
	const top = table.createTHead().insertRow();
	for (const cell of head) {
		const box = document.createElement('th');
		box.append(...cell.runs.map(runNode));
		top.append(box);
	}
	const body = table.createTBody();
	for (const row of rows) {
		const line = body.insertRow();
		for (const cell of row.cells) line.insertCell().append(...cell.runs.map(runNode));
	}
	return table;
}

/** Text for plain fields and, with it, a real table for those that take one. */
async function copyRich(text: string, html: string): Promise<boolean> {
	try {
		const as = (type: string, part: string) => new Blob([part], { type });
		await navigator.clipboard.write([new ClipboardItem({ 'text/plain': as('text/plain', text), 'text/html': as('text/html', html) })]);
		return true;
	} catch {
		return copyText(text);
	}
}

export function copyTable(block: MarkdownBlock, format: string): Promise<boolean> {
	const table = tableOf(block);
	if (format === 'chat') {
		const { text, html } = serializeTableElementForChat(table);
		return copyRich(text, html);
	}
	if (format === 'html') {
		const html = serializeTableElementToHtml(table);
		return copyRich(html, `<meta charset="utf-8">${html}`);
	}
	return copyText(format === 'csv' ? serializeTableElementToCsv(table) : serializeTableElementToMarkdown(table));
}
