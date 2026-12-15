import { expect, test } from 'vitest';
import { insideSites } from '../src/build-time-setup/inside-calls.ts';
import { insideRecorder } from '../src/build-time-setup/inside-record.ts';

const LAND = [
	'import { cover } from "./cover.ts";',
	'export async function land(name: string, look: string) {',
	'\tconst bytes = await load(name);',
	'\tconst made = { cover: new Uint8Array(4) };',
	'\tcover(made, look);',
	'\t[1, 2].map((n) => cover(made, n));',
	'\treturn made;',
	'}',
	'async function load(name: string) { return name; }',
].join('\n');

test("a call in the body of an exported function is a site keyed by the function's parameters; one in a callback is not", () => {
	const sites = insideSites('/app/land.ts', LAND, 'land');
	expect(sites.map(({ callee, parameters }) => [callee, parameters])).toEqual([
		['load', ['name', 'look']],
		['cover', ['name', 'look']],
	]);
	const at = sites[1]!;
	expect(LAND.slice(at.start, at.end)).toBe('cover(made, look)');
	expect(LAND.slice(at.start, at.calleeEnd)).toBe('cover');
});

test('no sites when the function reassigns a parameter, is not exported, or is in a .tsrx module', () => {
	expect(insideSites('/app/land.ts', LAND.replace('const bytes', 'look = "b"; const bytes'), 'land')).toEqual([]);
	expect(insideSites('/app/land.ts', LAND, 'load')).toEqual([]);
	expect(insideSites('/app/land.tsrx', LAND, 'land')).toEqual([]);
});

test('the recorder counts the work between entering and leaving a call and keeps the typed arrays it wrote', () => {
	const work = { units: 0 };
	const recorder = insideRecorder(work, () => 3);
	const fill = recorder.at(0, (made: { cover: Uint8Array; forest: Uint8Array }, value: number) => {
		work.units += 5;
		made.cover.fill(value);
	});
	const made = { cover: new Uint8Array(4), forest: new Uint8Array(2), name: 'x' };
	fill(made, 7);
	const record = recorder.sites.get(0)!;
	expect(record).toMatchObject({ hits: 1, units: 5, readsBefore: 3, returned: undefined });
	expect(record.writes!.map(([path, values]) => [path, [...(values as Uint8Array)]])).toEqual([[[0, 'cover'], [7, 7, 7, 7]]]);
});

test('a call that changes anything but the bytes of typed arrays it is handed is refused', () => {
	const recorder = insideRecorder({ units: 0 }, () => 0);
	recorder.at(0, (made: { name: string }) => void (made.name = 'y'))({ name: 'x' });
	recorder.at(1, (made: { cover?: Uint8Array }) => void (made.cover = new Uint8Array(1)))({ cover: new Uint8Array(1) });
	expect(recorder.sites.get(0)!.refused).toMatch(/other than by writing into typed arrays/);
	expect(recorder.sites.get(1)!.refused).toMatch(/other than by writing into typed arrays/);
});

test('an argument the function made and afterwards reads only through named members is checked on those members alone', () => {
	const source = [
		'export function land(look: string) {',
		'\tconst made = new Land(look);',
		'\tfill(made, look);',
		'\treturn { cover: made.cover, span: made.span };',
		'}',
		'export function shared(look: string) {',
		'\tconst made = new Land(look);',
		'\tfill(made, look);',
		'\treturn made;',
		'}',
	].join('\n');
	expect(insideSites('/app/land.ts', source, 'land')[0]!.readOnly).toEqual([[0, ['cover', 'span']]]);
	expect(insideSites('/app/land.ts', source, 'shared')[0]!.readOnly).toEqual([]);
	const work = { units: 0 };
	const recorder = insideRecorder(work, () => 0);
	const made = { cover: new Uint8Array(2), span: 1, helper: undefined as unknown };
	recorder.at(0, (land: typeof made) => {
		land.cover.fill(5);
		land.helper = () => 1;
	}, [[0, ['cover', 'span']]])(made);
	expect(recorder.sites.get(0)!.refused).toBeUndefined();
	expect(recorder.sites.get(0)!.writes!.map(([path]) => path)).toEqual([[0, 'cover']]);
});
