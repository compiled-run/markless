import { expect, test } from 'vitest';
import { browserGlobalAt } from '../src/browser-global.ts';

const at = (source: string, line: number, column = 1, filename = 'app/page.tsui') =>
	browserGlobalAt(source, { filename, line, column });

test('names the browser global a line reads', () => {
	const source =
		'export default function Page() @{\n\tconst wide = window.innerWidth;\n\t<main>{wide}</main>\n}\n';
	expect(at(source, 2)).toBe('window');
	expect(at(source, 3)).toBeUndefined();
	expect(at('export const at = () => location.href;\n', 1, 1, 'lib/at.ts')).toBe('location');
});

test('takes the one at the place when a line reads two', () => {
	const source = 'export const title = (text: string) => document.title + window.name + text;\n';
	expect(at(source, 1, source.indexOf('window') + 1, 'lib/title.ts')).toBe('window');
	expect(at(source, 1, source.indexOf('document') + 1, 'lib/title.ts')).toBe('document');
});

test('a name the file declares, a property, a type and text are not the browser global', () => {
	for (const line of [
		'export const read = (window: { size: number }) => window.size;',
		'export const read = (room: { window: number }) => room.window;',
		'export const read = (room: unknown) => room as Window & { document: string };',
		"export const read = () => 'window.innerWidth';",
		'export const read = () => windo;',
	])
		expect(at(line, 1, 1, 'lib/read.ts'), line).toBeUndefined();
});

test('a file that does not parse names nothing', () => {
	expect(at('export const = window', 1, 1, 'lib/broken.ts')).toBeUndefined();
});
