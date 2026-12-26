import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const CODE = 'MARKLESS_ASYNC_CATCH_WITHOUT_TRY';

const source = (body: string) => `import { computed } from '@markless/core';

export function Panel() @{
	const report = computed(async () => {
		await null;
		return { title: 'x' };
	});

	${body}
}`;

async function codes(body: string) {
	const result = await compileTsrxModule({ filename: 'src/Panel.tsui', source: source(body), symbols: [] });
	return result.semanticGraph.diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.severity]);
}

async function messages(body: string) {
	const result = await compileTsrxModule({ filename: 'src/Panel.tsui', source: source(body), symbols: [] });
	return result.semanticGraph.diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.message]);
}

// TSUI 0.13 rejects an @catch that does not follow an @try or @pending, so the parser names it.
test('an @catch written after an element instead of an @try stops the build at the parse', async () => {
	for (const body of [
		'<section><h2>{report.title}</h2> @catch (error) { <p>{error.message}</p> }</section>',
		'<ul>\n\t\t<li>one</li>\n\t\t@catch (failure, retry) {\n\t\t\t<em>Broken</em>\n\t\t}\n\t</ul>',
		'<article><span>a</span> @catch { <b>Failed</b> }</article>',
	])
		expect(await messages(body), body).toEqual([
			['MARKLESS_PARSE_ERROR', '@markless/yuku reported: TSUI1012: `@catch` must come right after an `@try` or `@pending` block. To write it as text, write `&#64;catch`.'],
		]);
});

// `&#64;catch` is the escape the parser accepts as text, so the catch check still names it.
test('an escaped @catch written after an element refuses', async () => {
	for (const body of [
		'<section><h2>a</h2> &#64;catch (error) { <p>b</p> }</section>',
		'<article><span>a</span> &#64;catch { <b>Failed</b> }</article>',
	])
		expect(await codes(body), body).toContainEqual([CODE, 'error']);
});

test('an @catch after an @try block, and prose naming @catch, compile clean', async () => {
	for (const body of [
		'<section>@try { <h2>{report.title}</h2> } @catch (error) { <p>{error.message}</p> }</section>',
		'<p>Write @catch (error) after a block to handle it.</p>',
		'<code>@catch (error)</code>',
	])
		expect(await codes(body), body).not.toContainEqual([CODE, 'error']);
});
