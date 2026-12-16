import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
	createEditorProject,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

// TypeScript stops its tsconfig search at node_modules, so a package file opened from there checks only under the package's own tsconfig.

const repoRoot = resolve(import.meta.dirname, '../../..');

let project = '';
let server: TypeScript7LanguageServer;

beforeAll(async () => {
	project = createEditorProject({
		'@markless/ui': join(repoRoot, 'packages/headless/components'),
		'@markless/typescript-plugin': join(repoRoot, 'packages/typescript-plugin'),
	});
	server = await TypeScript7LanguageServer.start(project);
}, 30_000);

afterAll(async () => {
	await server?.close();
	if (project) removeEditorProject(project);
});

test("a @markless/ui file opened from node_modules resolves the family's .tsrx module with its types", async () => {
	const index = join(project, 'node_modules/@markless/ui/src/select/index.ts');
	const text = readFileSync(index, 'utf8');
	server.show(index, text);

	const errors = (await server.diagnostics(index)).filter((diagnostic) => diagnostic.severity === 1);
	expect(errors).toEqual([]);

	const before = text.slice(0, text.indexOf('SelectContent as content')).split('\n');
	expect(
		await server.hoverText(index, { line: before.length - 1, character: before.at(-1)!.length }),
	).toContain('SelectContentProps');
});
