import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
	createEditorProject,
	cursorAt,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

let project = '';
let server: TypeScript7LanguageServer;

beforeAll(async () => {
	project = createEditorProject();
	server = await TypeScript7LanguageServer.start(project);
}, 30_000);

afterAll(async () => {
	await server?.close();
	if (project) removeEditorProject(project);
});

const job = '{ id: number; title: string; tags: string[] }';

test.each([
	['a markup expression', `<p>{job.§}</p>`],
	['an attribute value', `<input value={job.§} />`],
	['a call argument', `<p>{String(job.§)}</p>`],
	['an @if condition', `@if (job.§) {\n\t\t\t<b>set</b>\n\t\t}`],
	['an @for source', `@for (const tag of job.§) {\n\t\t\t<i>{tag}</i>\n\t\t}`],
	['an optional chain', `<p>{job?.§}</p>`],
])(
	'TypeScript 7.1 completes members right after a dot typed at the end of %s',
	async (_, markup) => {
		const file = join(project, 'member-dot.tsui');
		const { text, position } = cursorAt(`export function Row({ job }: { job?: ${job} }) @{
	<section>
		${markup}
	</section>
}
`);
		server.show(file, text);
		expect(await server.completionLabels(file, position, '.')).toEqual(
			expect.arrayContaining(['id', 'title', 'tags']),
		);
	},
);
