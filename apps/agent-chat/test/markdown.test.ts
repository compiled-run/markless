import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markdownBlocks, markdownReader } from '../lib/markdown.ts';

const TEXTS = [
	'# Title\n\nFirst paragraph with `code` and **bold**.\n\nSecond [link](https://example.com).',
	'- one\n- two\n\n- loose three\n\n  continued\n\nAfter the list.',
	'1. first\n\n2. second\n\nText\n\n3) restarted\n* other\n- third',
	'```ts\nconst a = 1;\n\n\nconst b = 2;\n```\n\nafter\n\n~~~\nx\n\n~~~~\n\ny\n~~~\n\nend',
	'> quote\nlazy\n\n> another quote\n\n> [!NOTE]\n> alert',
	'before\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\nAfter the table.\n| c |\n| - |\n| 3 |',
	'para\n\n    indented code\n\n   next',
	'Setext\n===\n\nnext\n---\n\n- [ ] task\n- [x] done\n\n***\nlast',
	'See [one] and [two][one].\n\nMore.\n\n[one]: https://example.com\n\nAfter [one].',
	'A note[^1].\n\nMore.\n\n[^1]: The note.\n\nEnd.',
	'Note: <details><summary>More</summary>\n\nBody</details>\n\n<div>\n\ninside\n\n</div>\n\nend',
	'$$\nx\n\ny\n$$\n\nafter $z$\n\n:::note\n\ninside\n\n:::\n\nend',
	'line  \nbreak\\\nand https://example.com\r\n\r\n\ttab\r\n\r\nend',
];

for (const text of TEXTS)
	test(`a streamed text reads as the whole text does, at every length: ${JSON.stringify(text)}`, () => {
		const read = markdownReader();
		const inPieces = markdownReader();
		for (let end = 0; end <= text.length; end++) {
			const cut = text.slice(0, end);
			const whole = markdownBlocks(cut);
			assert.deepEqual(read('m', cut), whole, JSON.stringify(cut));
			if (end % 7 === 0) assert.deepEqual(inPieces('m', cut), whole, JSON.stringify(cut));
		}
	});

test('closed blocks stay the same objects while the text grows, and an unchanged text is not read again', () => {
	const read = markdownReader();
	const first = read('m', 'One.\n\nTwo.\n');
	const next = read('m', 'One.\n\nTwo.\nAnd');
	assert.equal(next[0], read('m', 'One.\n\nTwo.\nAnd more')[0]);
	assert.deepEqual(first.map((block) => block.key), next.map((block) => block.key));
	assert.equal(read('n', 'One.'), read('n', 'One.'));
	assert.deepEqual(read('m', 'Another text'), markdownBlocks('Another text'));
});

const kinds = (text: string) => markdownBlocks(text).map(({ kind, marker, gap, indent }) => ({ kind, marker, gap, indent }));

test('list items carry the marker and the distance a browser gives them in a real list', () => {
	assert.deepEqual(kinds('text\n\n- one\n  - two\n    - three\n- four'), [
		{ kind: 'p', marker: '', gap: 'none', indent: 0 },
		{ kind: 'li', marker: 'disc', gap: 'before', indent: 1.25 },
		{ kind: 'li', marker: 'circle', gap: 'both', indent: 2.5 },
		{ kind: 'li', marker: 'square', gap: 'both', indent: 3.75 },
		{ kind: 'li', marker: 'disc', gap: 'after', indent: 1.25 },
	]);
	assert.deepEqual(markdownBlocks('3. a\n   1. b\n      1. c\n      2. d').map((block) => block.marker), ['"3. "', '"a. "', '"i. "', '"ii. "']);
});

test('what stands inside a list item keeps its paragraphs and stands below its text', () => {
	const blocks = markdownBlocks('- first\n\n  second\n\n  ```ts\n  x\n  ```');
	assert.deepEqual(blocks.map(({ kind, indent }) => [kind, indent]), [['li', 1.25], ['p', 1.25], ['pre', 1.25]]);
	assert.equal(blocks[1]?.runs[0]?.text, 'second');
});

test('a task shows a box instead of a marker', () => {
	const blocks = markdownBlocks('- [ ] open\n- [x] done');
	assert.deepEqual(blocks.map(({ marker, task, runs }) => [marker, task, runs.map((run) => run.text).join('').trim()]), [['none', 'open', 'open'], ['none', 'done', 'done']]);
});

test('a code block knows its language and the file it names', () => {
	const named = (fence: string) => markdownBlocks(`${fence}\nx\n\`\`\``).map(({ language, title }) => [language, title])[0];
	assert.deepEqual(named('```ts'), ['ts', '']);
	assert.deepEqual(named('```'), ['text', '']);
	assert.deepEqual(named('```tsx title="src/App.tsx"'), ['tsx', 'src/App.tsx']);
	assert.deepEqual(named('```js lib/a.js'), ['js', 'lib/a.js']);
});

test('what a user typed keeps its line breaks and the blanks before a line', () => {
	const runs = markdownBlocks('one\n  two', 'user')[0]?.runs ?? [];
	assert.equal(runs.map((run) => run.text).join(''), 'one\n  two');
	assert.deepEqual(runs.filter((run) => run.keepsBlanks).map((run) => run.text), ['\n', '  ']);
	assert.equal(markdownBlocks('one\ntwo')[0]?.runs.some((run) => run.keepsBlanks), false);
});
