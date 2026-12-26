import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const ORDER_CODE = 'MARKLESS_ASYNC_ARM_ORDER';

const wrap = (arms: string) => `import { computed, state } from '@markless/core';

export function Search() @{
	let query = state('');
	const results = computed(async () => {
		const q = query;
		await null;
		return { q };
	});

	<main>
		@try {
			<ul>{results.q}</ul>
		} ${arms}
	</main>
}`;

async function compiled(arms: string) {
	return compileTsrxModule({
		filename: 'src/Search.tsui',
		source: wrap(arms),
		symbols: [],
	});
}

async function codes(arms: string) {
	return (await compiled(arms)).semanticGraph.diagnostics.map((diagnostic) => [
		diagnostic.code,
		diagnostic.severity,
	]);
}

// TSUI 0.13 rejects an @pending that does not follow its @try, so the parser names it.
test('an @pending written after @catch stops the build at the parse with the TSUI code', async () => {
	for (const arms of [
		'@catch (error) { <p>{error.message}</p> } @pending { <p>Loading</p> }',
		'@catch { <p>Failed</p> }\n\t\t@pending\n\t\t{ <p>Loading</p> }',
		'@catch { <p>Failed</p> } @pending { <><b>Loading</b><i>soon</i></> }',
	]) {
		const [diagnostic, ...rest] = (await compiled(arms)).semanticGraph.diagnostics;
		expect(rest, arms).toEqual([]);
		expect(diagnostic, arms).toMatchObject({
			code: 'MARKLESS_PARSE_ERROR',
			severity: 'error',
			message: '@markless/yuku reported: TSUI1012: `@pending` must come right after an `@try` block. To write it as text, write `&#64;pending`.',
		});
	}
});

// `&#64;pending` is the escape the parser accepts as text, so the arm-order check still names it.
test('an escaped @pending after @catch refuses with the arm-order code', async () => {
	expect(await codes('@catch { <p>Failed</p> } &#64;pending { <p>Loading</p> }')).toContainEqual([
		ORDER_CODE,
		'error',
	]);
});

test('@pending before @catch, or either arm alone, compiles clean', async () => {
	for (const arms of [
		'@pending { <p>Loading</p> } @catch (error) { <p>{error.message}</p> }',
		'@pending { <p>Loading</p> }',
		'@catch { <p>Failed</p> }',
	])
		expect(await codes(arms), arms).toEqual([]);
});

test('prose after an @try that merely mentions pending stays clean', async () => {
	expect(await codes('@catch { <p>Failed</p> } still pending, sorry')).not.toContainEqual([
		ORDER_CODE,
		'error',
	]);
});
