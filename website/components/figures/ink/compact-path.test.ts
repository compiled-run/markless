import { describe, expect, it } from 'vitest';
import { compactArt, compactPath } from './compact-path.ts';

// The absolute points a path visits, to compare a compacted path with the one it came from.
function points(d: string): number[][] {
	const tokens = d.match(/[MmLlQqCcZz]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
	const arity: Record<string, number> = { m: 2, l: 2, q: 4, c: 6 };
	const visited: number[][] = [];
	let command = '';
	let x = 0;
	let y = 0;
	let startX = 0;
	let startY = 0;
	for (let at = 0; at < tokens.length; ) {
		const token = tokens[at]!;
		if (/[a-z]/i.test(token)) {
			command = token;
			at++;
			if (command.toLowerCase() === 'z') {
				x = startX;
				y = startY;
				visited.push([x, y]);
				continue;
			}
		} else if (command === 'm') command = 'l';
		else if (command === 'M') command = 'L';
		const size = arity[command.toLowerCase()]!;
		const relative = command === command.toLowerCase();
		const args = tokens.slice(at, at + size).map(Number);
		at += size;
		const segment: number[] = [];
		for (let index = 0; index < size; index += 2)
			segment.push(Math.round(((relative ? x : 0) + args[index]!) * 1e6) / 1e6, Math.round(((relative ? y : 0) + args[index + 1]!) * 1e6) / 1e6);
		[x, y] = segment.slice(-2) as [number, number];
		if (command.toLowerCase() === 'm') [startX, startY] = [x, y];
		visited.push(segment);
	}
	return visited;
}

describe('compactPath', () => {
	it('writes each step relative to the last point', () => {
		expect(compactPath('M10 20L11.5 20.2L13 19.9')).toBe('M10 20l1.5.2 1.5-.3');
		expect(compactPath('M0 0Q1 1 2 0Z')).toBe('M0 0q1 1 2 0z');
	});

	it('starts a later outline from where the last one closed', () => {
		const d = 'M0 0L1 0Z M5 5L6 5L6 6';
		expect(compactPath(d)).toBe('M0 0l1 0zm5 5 1 0 0 1');
		expect(points(compactPath(d))).toEqual(points(d));
	});

	it('visits the same points as the absolute path, curves included', () => {
		const d = 'M226.8 231.8L226 231.7Q224.4 231.7 222.8 231.7L-3.5 0.25C1 2 3 4 5 6ZM7 8L9 10';
		expect(points(compactPath(d))).toEqual(points(d));
	});

	it('keeps the first point absolute, so two compacted paths still join', () => {
		const a = 'M10 10L20 20';
		const b = 'M100 100L110 90';
		expect(points(compactPath(a) + compactPath(b))).toEqual(points(a + b));
	});

	it('passes every other string through unchanged', () => {
		for (const text of ['matrix(1 0 0 1 4 5)', '--cart:3', 'Move along', 'M1e-5 0L1 1', 'm1 1l2 2', ''])
			expect(compactPath(text)).toBe(text);
	});
});

describe('compactArt', () => {
	it('compacts the paths in a drawing and leaves its numbers and labels alone', () => {
		const art = { width: 680, label: 'cart', parts: [{ ink: 'M0 0L1 1', length: 12.5 }], matrix: 'matrix(1 0 0 1 2 3)' };
		expect(compactArt(art)).toEqual({ width: 680, label: 'cart', parts: [{ ink: 'M0 0l1 1', length: 12.5 }], matrix: 'matrix(1 0 0 1 2 3)' });
	});
});
