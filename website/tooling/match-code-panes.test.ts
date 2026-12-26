import { expect, test } from 'vitest';
import { paintedPanes } from './match-code-panes.ts';

const saved = (runs: readonly { text: string; style?: string }[], code = 'a b') =>
	`export const pane: readonly PreviewFile[] = ${JSON.stringify([
		{ name: 'a.ts', code, lines: [{ id: 'l0', runs: runs.map((run, index) => ({ id: `r${index}`, ...run })) }] },
	])};`;
const reference = saved([{ text: 'a', style: 'red' }, { text: ' b', style: 'blue' }]);

test('the same colours match when the text is cut at another space', () => {
	expect(paintedPanes(saved([{ text: 'a ', style: 'red' }, { text: 'b', style: 'blue' }]))).toBe(paintedPanes(reference));
});

test('another colour, another letter or another source does not match', () => {
	expect(paintedPanes(saved([{ text: 'a b', style: 'red' }]))).not.toBe(paintedPanes(reference));
	expect(paintedPanes(saved([{ text: 'a', style: 'red' }, { text: ' c', style: 'blue' }]))).not.toBe(paintedPanes(reference));
	expect(paintedPanes(saved([{ text: 'a', style: 'red' }, { text: ' b', style: 'blue' }], 'a  b'))).not.toBe(paintedPanes(reference));
});
