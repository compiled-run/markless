import { expect, test } from 'vitest';
import { differingFiles, type RuntimeOutput, samePage } from './runtime-output.ts';

const built = (
	files: Record<string, string>,
	inlineScripts?: RuntimeOutput['inlineScripts'],
): RuntimeOutput => ({
	files: new Map(
		Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)]),
	),
	...(inlineScripts && { inlineScripts }),
});
const [nodeList, bunList] = ['build/page-scripts-11111111.js', 'build/page-scripts-22222222.js'];
const node = built(
	{ 'build/a.js': 'a', 'build/a.js.gz': 'zlib', [nodeList]: 'x' },
	{ file: nodeList, texts: ['run(a)', 'run(a),b'] },
);
const bun = built(
	{ 'build/a.js': 'a', 'build/a.js.gz': 'zlib-ng', [bunList]: 'y' },
	{ file: bunList, texts: ['run( a )', 'run( a ), b'] },
);

test('compressed copies and the text of inline scripts may differ, nothing else', () => {
	expect(differingFiles(node, bun)).toEqual([]);
	expect(
		differingFiles(built({ 'a.js': 'a', 'b.js': 'b' }), built({ 'a.js': 'A', 'c.js': 'c' })),
	).toEqual(['a.js', 'b.js', 'c.js']);
	const oneLess = { ...bun, inlineScripts: { file: bunList, texts: ['run( a )'] } };
	expect(differingFiles(node, oneLess)).toEqual(['inline page scripts: 2 and 1']);
});

test('a page is the same when only the text of its inline scripts differs', () => {
	const page = (html: string, status = 200) => ({ status, html });
	const long = page('<p>1</p><script>run( a ), b</script>');
	expect(samePage(page('<p>1</p><script>run(a),b</script>'), node, long, bun)).toBe(true);
	expect(samePage(page('<p>1</p><script>run(a)</script>'), node, long, bun)).toBe(false);
	expect(samePage(page('<p>1</p>'), node, page('<p>2</p>'), bun)).toBe(false);
	expect(samePage(page('same'), node, page('same', 500), bun)).toBe(false);
});
