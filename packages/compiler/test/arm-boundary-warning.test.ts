import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { collectTsrxAuthorWarnings } from '../src/type-service.ts';

const CODE = 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER';
const FILENAME = 'src/JobPage.tsui';

const COMPONENTS = `
import { computed, state } from '@markless/core';

function Editor({ draft }) @{
	let saved = state(false);
	<form><textarea value={draft} /><button onClick={() => (saved = true)}>Save</button></form>
}

function Note({ title }) @{
	let open = state(false);
	<p>{title}<button onClick={() => (open = !open)}>more</button></p>
}

function Timeline({ heading }) @{
	let older = state(0);
	<ol><li>{heading}</li><li onClick={() => older++}>{older}</li></ol>
}

async function load(id) {
	return id === '404' ? null : { title: id, owner: 'ops' };
}
`;

function editorPage(allow = '') {
	return `${COMPONENTS}
export function DraftPage({ id }) @{
	let open = state(false);
	let draft = state('');
	const detail = computed(async () => await load(id));
	<main>
		<button onClick={() => (open = !open)}>Edit</button>
		@try {
			<section>
				<h1>{detail.title}</h1>
				${allow}
				@if (open) {
					<Editor draft={draft} />
				}
			</section>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;
}

function jobPage(present: string) {
	return `${COMPONENTS}
export function JobPage({ id }) @{
	let heading = state('Timeline');
	const detail = computed(async () => await load(id));
	<main>
		@try {
			@if (detail === null) {
				<section>Not found</section>
			} @else {
				<article>${present}</article>
			}
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;
}

async function buildWarning(source: string) {
	const compiled = await compileTsrxModule({ filename: FILENAME, source, symbols: [] });
	return collectTsrxModuleDiagnostics(compiled).find((diagnostic) => diagnostic.code === CODE);
}

function editorWarning(source: string) {
	return collectTsrxAuthorWarnings(source, FILENAME).find(
		(diagnostic) => diagnostic.code === CODE,
	);
}

test('the build places the warning at the @if', async () => {
	const source = editorPage();
	expect(await buildWarning(source)).toMatchObject({
		severity: 'warning',
		message: expect.stringContaining('by running <Editor>'),
		primarySpan: { filename: FILENAME, start: source.indexOf('@if') },
	});
});

test('the editor reports the same warning the build prints', async () => {
	const source = editorPage();
	const built = await buildWarning(source);
	expect(built).toBeDefined();
	expect(editorWarning(source)).toMatchObject({
		severity: 'warning',
		message: built?.message,
		primarySpan: built?.primarySpan,
	});
});

test('markless-allow above the @if quiets it in the build and the editor alike', async () => {
	const source = editorPage(`// markless-allow ${CODE}: the draft lives in the page`);
	expect(await buildWarning(source)).toMatchObject({ suppressed: true });
	expect(editorWarning(source)).toBeUndefined();
});

test('a found-or-not-found page whose every component reads the found value is quiet', async () => {
	const source = jobPage('<Note title={detail.title} /><Timeline heading={detail.owner} />');
	expect(await buildWarning(source)).toBeUndefined();
	expect(editorWarning(source)).toBeUndefined();
});

test('the same check warns when one component in the arm does not read the tested value', async () => {
	const source = jobPage('<Note title={detail.title} /><Timeline heading={heading} />');
	const built = await buildWarning(source);
	expect(built).toMatchObject({ message: expect.stringContaining('<Timeline>') });
	expect(editorWarning(source)).toMatchObject({ message: built?.message });
});
