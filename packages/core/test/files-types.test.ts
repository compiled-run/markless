import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, vi } from 'vitest';
import { messages, STRICT_OPTIONS, typeDiagnostics } from '../../../scripts/test-utils/typescript.ts';
import { files } from '../src/index.ts';

vi.setConfig({ testTimeout: 30_000 });

const declaration = readFileSync(resolve(import.meta.dirname, '../src/framework-api.ts'), 'utf8');

function errorsIn(body: string, generated = ''): string[] {
	const call = '/call.ts';
	const diagnostics = typeDiagnostics(
		[call, ...(generated ? ['/generated.d.ts'] : [])],
		STRICT_OPTIONS,
		new Map([
			['/framework-api.ts', declaration],
			...(generated ? [['/generated.d.ts', generated] as const] : []),
			[
				call,
				`import { files } from './framework-api';\ntype Post = { title: string; draft?: boolean };\n${body}`,
			],
		]),
	);
	return messages(diagnostics.filter(({ fileName }) => fileName === call));
}

test('each item has the details typed as written, and the name of its file', () => {
	expect(
		errorsIn(
			"const [post] = files<Post>('./posts');\nconst fileName: string = post!.fileName;\nconst title: string = post!.title;\nvoid fileName; void title;",
		),
	).toEqual([]);
	expect(errorsIn("void files<Post>('./posts')[0]!.titel;").join()).toContain('titel');
	expect(errorsIn("void files<Post>('./posts')[0]!.frontmatter;").join()).toContain('frontmatter');
	expect(errorsIn("const name: string = files<Post>('./posts')[0]!.name;\nvoid name;").length).toBe(1);
	expect(errorsIn("const length: number = files<Post>('./posts')[0]!.length;\nvoid length;").length).toBe(1);
	expect(errorsIn("files<Post>('./posts').sort();").join()).toContain('sort');
});

test('an item can stand as a tag, and still goes where its details are asked for', () => {
	expect(
		errorsIn(
			"type Tag = (props: never) => unknown;\nconst [post] = files<Post>('./posts');\nconst tag: Tag = post!;\nconst details: Post & { readonly fileName: string } = post!;\nvoid tag; void details;",
		),
	).toEqual([]);
	expect(
		errorsIn("const tag: (props: never) => unknown = files<Post>('./posts').find(({ title }) => title);\nvoid tag;").length,
	).toBe(1);
});

test('an interface is a type too', () => {
	expect(
		errorsIn("interface Note { title: string }\nvoid files<Note>('./notes')[0]?.title;"),
	).toEqual([]);
});

test('a name the author uses keeps its own type', () => {
	expect(
		errorsIn(
			"type Person = { name: string; length: number; id: 7 };\nconst [person] = files<Person>('./people');\nconst name: string = person!.name;\nconst length: number = person!.length;\nconst id: 7 = person!.id;\nvoid name; void length; void id;",
		),
	).toEqual([]);
	expect(
		errorsIn("const name: string = files<{ name: number }>('./people')[0]!.name;\nvoid name;").length,
	).toBe(1);
});

test('a call without a type is an error that says to write it', () => {
	expect(errorsIn("void files('./posts');").join()).toContain(
		'Write the type of the details at the top of each file',
	);
});

test('a type on the variable does not stand in for the one on the call', () => {
	expect(
		errorsIn(
			"const posts: readonly (Post & { readonly fileName: string })[] = files('./posts');\nvoid posts;",
		).length,
	).toBeGreaterThan(0);
});

test('generated folder names are accepted beside any other folder', () => {
	const generated =
		"import './framework-api';\ndeclare module './framework-api' { interface MarklessGeneratedFiles { readonly '#content/posts': true } }";
	expect(
		errorsIn("void files<Post>('#content/posts');\nvoid files<Post>('./posts');", generated),
	).toEqual([]);
	expect(errorsIn('void files<Post>(3);', generated).length).toBe(1);
});

test('a call no build read says so', () => {
	expect(() => files<{ title: string }>('./posts')).toThrow(
		"files(\"./posts\") was not read by the build. Call it in a component, or at the top level of a .ts or .tsui file.",
	);
});
