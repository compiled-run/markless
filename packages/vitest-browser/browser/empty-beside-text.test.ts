import { expect, test } from 'vitest';
import { render, renderSSR } from '../src/index.ts';
import Page from './empty-beside-text/page.tsui';

const expected = (tags: ReadonlyArray<string>) => {
	const rows = tags.join(' ') || 'none';
	return {
		before: `Tags: ${rows}`,
		after: `${rows} end`,
		around: `Tags: ${rows} end`,
		element: `All tags: ${rows} end`,
		space: `Tags ${rows}`,
		last: `Tags: ${rows} end all`,
	};
};
const words = (line: Element) =>
	[...line.childNodes]
		.filter((node) => node.nodeType !== Node.COMMENT_NODE)
		.map((node) => node.textContent!.trim())
		.filter(Boolean)
		.join(' ');
const shown = (container: Element) =>
	Object.fromEntries([...container.querySelectorAll('p')].map((line) => [Object.keys(line.dataset)[0], words(line)]));

for (const [drawn, draw] of [
	['in the browser', () => render(Page)],
	['by the server', () => renderSSR(Page)],
] as const)
	test(`rows take the place of @empty content that stands beside text, drawn ${drawn}`, async () => {
		const { container } = await draw();
		let tags: string[] = [];
		await expect.poll(() => shown(container)).toEqual(expected(tags));
		for (const press of ['add', 'add', 'clear', 'add']) {
			container.querySelector<HTMLButtonElement>(`[data-${press}]`)!.click();
			tags = press === 'add' ? [...tags, `t${tags.length}`] : [];
			await expect.poll(() => shown(container), press).toEqual(expected(tags));
		}
	});
