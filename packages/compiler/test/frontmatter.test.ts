import { isMap, isScalar } from 'yaml';
import { expect, test } from 'vitest';
import { detailNamed, readFrontmatter } from '../src/frontmatter.ts';

test('values keep what was written: a date is text, a number a number', () => {
	const source =
		'---\ntitle: First post\ndate: 2026-01-02\nweight: 3\ndraft: true\ntags: [a, b]\nauthor:\n  name: Ada\nempty:\n---\nBody --- here\n';
	const found = readFrontmatter(source)!;
	expect(found.problem).toBeUndefined();
	expect(found.values).toEqual({
		title: 'First post',
		date: '2026-01-02',
		weight: 3,
		draft: true,
		tags: ['a', 'b'],
		author: { name: 'Ada' },
		empty: null,
	});
	expect(source.slice(found.bodyStart)).toBe('Body --- here\n');
});

test.each([
	['plain', '---\ntitle: Hi\n---\nBody'],
	['CRLF', '---\r\ntitle: Hi\r\n---\r\nBody'],
	['BOM', '\uFEFF---\ntitle: Hi\n---\nBody'],
	['nothing below', '---\ntitle: Hi\n---'],
])('a node range leads to its text in the file: %s', (_name, source) => {
	const { document, start, values, problem } = readFrontmatter(source)!;
	expect(problem).toBeUndefined();
	expect(values).toEqual({ title: 'Hi' });
	const { contents } = document;
	const pair = isMap(contents) ? contents.items[0]! : undefined;
	const value = isScalar(pair?.value) ? pair.value : undefined;
	const [from, to] = value!.range!;
	expect(source.slice(start + from, start + to)).toBe('Hi');
});

test('a file without details, and one with an empty block', () => {
	expect(readFrontmatter('# Hi\n\n---\n')).toBeUndefined();
	expect(readFrontmatter('')).toBeUndefined();
	expect(readFrontmatter('---\n---\nBody')).toMatchObject({ values: {} });
	expect(readFrontmatter('---\n---\nBody')!.problem).toBeUndefined();
	expect(readFrontmatter('---\n# only a note\n---\n')!.problem).toBeUndefined();
});

test('a problem has its place in the file, and the rest is still read', () => {
	const source = '---\ntitle: Hi\ntags: [a\ndraft: true\n---\n';
	const found = readFrontmatter(source)!;
	expect(found.values).toMatchObject({ title: 'Hi' });
	expect(found.problem!.start).toBeGreaterThan(source.indexOf('tags'));

	const twice = '---\ntitle: One\ntitle: Two\n---\n';
	expect(twice.slice(readFrontmatter(twice)!.problem!.start)).toMatch(/^title: Two/);
});

test('details that are no names with values are a problem', () => {
	const source = '---\n- a\n- b\n---\n';
	const { problem, values } = readFrontmatter(source)!;
	expect(values).toEqual({});
	expect(source.slice(problem!.start, problem!.end)).toBe('- a\n- b\n');
	expect(readFrontmatter('---\njust words\n---\n')!.problem).toBeDefined();
});

test('a block that is never closed is a problem on its first line, with the values read so far', () => {
	const { problem, values } = readFrontmatter('---\ntitle: Hi\n')!;
	expect(values).toEqual({ title: 'Hi' });
	expect(problem).toMatchObject({ start: 0, end: 3 });
});

test('a name that points at nothing yet keeps the reader going', () => {
	expect(readFrontmatter('---\ntitle: *\n---\n')!.problem).toBeDefined();
	expect(readFrontmatter('---\ntitle: *gone\n---\n')!.problem).toBeDefined();
});

test.each([
	['title: Hi\nby: *gone', '*gone'],
	['by: &me { friend: *me }', '*me'],
	['date: !!timestamp 2026-01-09', '2026-01-09'],
	['tags: !!set { a, b }', '{ a, b }'],
])('a value that is no text, number, list or group is a problem at its place: %s', (details, place) => {
	const source = `---\n${details}\n---\n`;
	const { problem, values } = readFrontmatter(source)!;
	expect(source.slice(problem!.start, problem!.end)).toContain(place);
	expect(values).toEqual({});
});

test('a name used for a value above it, and a plain tag, are read', () => {
	const { values, problem } = readFrontmatter('---\nby: &me { name: Ada }\nseen: *me\nyear: !!str 2026\n---\n')!;
	expect(problem).toBeUndefined();
	expect(values).toEqual({ by: { name: 'Ada' }, seen: { name: 'Ada' }, year: '2026' });
});

test('the name of a detail is found where the file writes it, and nowhere deeper', () => {
	const source = '---\nabout: { fileName: no }\n"title": One\n---\n';
	const details = readFrontmatter(source)!;
	const { start, end } = detailNamed(details, 'title')!;
	expect(source.slice(start, end)).toBe('"title"');
	expect(detailNamed(details, 'fileName')).toBeUndefined();
});

test('a name written as `*word` is the one it stands for', () => {
	const source = '---\nfirst: &word title\n*word : One\n---\n';
	const details = readFrontmatter(source)!;
	expect(details.values).toEqual({ first: 'title', title: 'One' });
	const { start, end } = detailNamed(details, 'title')!;
	expect(source.slice(start, end)).toBe('*word');
});
