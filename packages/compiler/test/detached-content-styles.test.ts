import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function compile(markup: string) {
	const result = await compileTsrxModule({
		filename: '/workspace/app/src/Page.tsrx',
		source: `
export default function Page() @{
	<main>
		${markup}
	</main>
}
`,
		symbols: [],
	});
	return {
		html: result.renderData.chunks.map((chunk) => chunk.statics.join('')).join(''),
		sheets: result.publicRenderPlan.styleScopes.map((scope) => scope.cssText),
		codes: result.semanticGraph.diagnostics.map((diagnostic) => diagnostic.code),
	};
}

test('a <style> inside <noscript> is served there as written, not moved into the scoped sheet', async () => {
	const { html, sheets, codes } = await compile(
		'<noscript><style media="screen">.tabs-list { display: none; }</style></noscript><p>after</p>',
	);

	expect(codes).toEqual([]);
	expect(sheets).toEqual([]);
	expect(html).toBe(
		'<main><noscript><style media="screen">.tabs-list { display: none; }</style></noscript><p>after</p></main>',
	);
});

test('a <style> inside <template> content stays in the template, beside a scoped block that still scopes', async () => {
	const { html, sheets, codes } = await compile(
		'<template shadowrootmode="open"><style>:host { color: blue; }</style><slot></slot></template><p class="x">x</p><style>.x { color: red; }</style>',
	);

	expect(codes).toEqual([]);
	expect(sheets).toHaveLength(1);
	expect(sheets[0]).toMatch(/^\.x\.mk-[a-z0-9]+ \{ color: red; \}$/);
	expect(html).toContain('<style>:host { color: blue; }</style><slot');
	expect(html).not.toContain('.x {');
});

test('a <style> that is not inside detached content keeps the scoped sheet it had', async () => {
	const { html, sheets, codes } = await compile(
		'<noscript><b>no scripts</b></noscript><p class="y">y</p><style>.y { color: red; }</style>',
	);

	expect(codes).toEqual([]);
	expect(sheets).toHaveLength(1);
	expect(sheets[0]).toMatch(/^\.y\.mk-[a-z0-9]+ \{ color: red; \}$/);
	expect(html).not.toContain('<style');
});
