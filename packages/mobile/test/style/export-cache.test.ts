import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import {
	dragonMachineFonts,
	styleExportKey,
	styleInputName,
	type DragonMachineFonts,
} from '../../src/style/export.ts';

const scratch = mkdtempSync(join(tmpdir(), 'style-export-key-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const write = (path: string, text: string) => {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, text);
};
const dragon = join(scratch, 'dragon');
const git = (...args: string[]) =>
	execFileSync('git', ['-C', dragon, ...args], {
		stdio: 'ignore',
		// Under the pre-commit hook GIT_DIR and GIT_INDEX_FILE name the hook's repository; this one is the scratch checkout.
		env: {
			...Object.fromEntries(
				Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
			),
			GIT_AUTHOR_NAME: 't',
			GIT_AUTHOR_EMAIL: 't@t',
			GIT_COMMITTER_NAME: 't',
			GIT_COMMITTER_EMAIL: 't@t',
		},
	});
write(join(dragon, 'package.json'), '{}');
// Dragon's own readers of the machine's fonts, at the paths the key reads them from, answering from files the tests change.
const imageFile = join(scratch, 'system.img');
const iosBuild = join(scratch, 'ios-build.txt');
write(imageFile, 'image');
write(iosBuild, '24B8117');
write(
	join(dragon, 'packages/parity/src/system-fonts/coretext.ts'),
	`import { readFileSync } from 'node:fs';\nexport const iosRuntimeRoot = () => ({ root: '/mnt/random', build: readFileSync(${JSON.stringify(iosBuild)}, 'utf8') });\n`,
);
write(
	join(dragon, 'packages/parity/src/system-fonts/android.ts'),
	`export const androidSystemImagePath = () => ${JSON.stringify(imageFile)};\n`,
);
git('init', '-q');
git('add', '.');
git('commit', '-q', '-m', 'one');
const input = join(scratch, 'app', 'native-style-input', 'index.json');
const font = join(scratch, 'app', 'styles', 'fonts', 'Face.woff2');
const inputText = (extra = '') =>
	JSON.stringify({
		component: `AllNotes${extra}`,
		fonts: [{ url: './fonts/Face.woff2', file: '../styles/fonts/Face.woff2' }],
		images: [{ src: '/photo.png', file: '../public/photo.png' }],
	});
write(input, inputText());
write(font, 'font bytes');
const image = join(scratch, 'app', 'public', 'photo.png');
write(image, 'image bytes');
const machine = (): DragonMachineFonts => ({ ios: 'i', android: 'a' });

describe('the Dragon style export cache key', () => {
	test('changes with the input, a font file it names, the plan flag and the Dragon commit', () => {
		const before = styleExportKey(input, dragon, true);
		expect(before).toBeDefined();
		expect(styleExportKey(input, dragon, true)).toBe(before);
		expect(styleExportKey(input, dragon, false)).not.toBe(before);
		expect(styleExportKey(input, dragon, 'mac')).not.toBe(before);

		write(input, inputText(' edited'));
		expect(styleExportKey(input, dragon, true)).not.toBe(before);
		write(input, inputText());

		write(font, 'other font bytes');
		expect(styleExportKey(input, dragon, true)).not.toBe(before);
		write(font, 'font bytes');
		expect(styleExportKey(input, dragon, true)).toBe(before);

		write(join(dragon, 'engine.ts'), 'a');
		git('add', '.');
		git('commit', '-q', '-m', 'two');
		expect(styleExportKey(input, dragon, true)).not.toBe(before);
	});

	test('changes with an image file the input names', () => {
		const before = styleExportKey(input, dragon, true);
		write(image, 'other image bytes');
		expect(styleExportKey(input, dragon, true)).not.toBe(before);
		write(image, 'image bytes');
		expect(styleExportKey(input, dragon, true)).toBe(before);
	});

	test('changes with the iOS simulator runtime and the Android system image Dragon measures with', () => {
		const at = { ios: '24B8117', android: '/sdk/system.img 100 1' };
		const keyWith = (fonts: DragonMachineFonts) => styleExportKey(input, dragon, true, {}, () => fonts);
		const before = keyWith(at);
		expect(keyWith({ ...at })).toBe(before);
		expect(keyWith({ ...at, ios: '24C5089' })).not.toBe(before);
		expect(keyWith({ ...at, android: '/sdk/system.img 100 2' })).not.toBe(before);
		expect(keyWith({ ...at, ios: 'unavailable: no runtime' })).not.toBe(before);
	});

	test.each(['DRAGON_PLAN_HEIGHT_CHECK', 'DRAGON_STATE_GROUPS', 'DRAGON_EXPORT_MAX_MB', 'DRAGON_ANDROID_SYSTEM_IMAGE'])(
		'changes with %s',
		(name) => {
			const before = styleExportKey(input, dragon, true, {}, machine);
			const always = styleExportKey(input, dragon, true, { [name]: 'always' }, machine);
			expect(always).not.toBe(before);
			expect(styleExportKey(input, dragon, true, { [name]: 'other' }, machine)).not.toBe(always);
		},
	);

	test('does not change with DRAGON_EXPORT_TRACE, which only writes stage lines to stderr', () => {
		expect(styleExportKey(input, dragon, true, { DRAGON_EXPORT_TRACE: '1' }, machine)).toBe(
			styleExportKey(input, dragon, true, {}, machine),
		);
	});

	test("reads the runtime and the image with the Dragon checkout's own code", () => {
		// Each read names a different setting, so none is the process's memo of another.
		const read = (n: number) => dragonMachineFonts(dragon, { ...process.env, DRAGON_TEST_READ: String(n) });
		const first = read(1);
		expect(first.ios).toBe('24B8117');
		expect(first.android.startsWith(`${imageFile} 5 `)).toBe(true);
		write(iosBuild, '24C5089');
		write(imageFile, 'a larger image');
		const second = read(2);
		expect(second.ios).toBe('24C5089');
		expect(second.android).not.toBe(first.android);
		rmSync(imageFile);
		expect(read(3).android).toMatch(/^unavailable: /);
		write(imageFile, 'image');
		write(iosBuild, '24B8117');
	});

	test('names an input inside the checkout from its root, and one outside by its absolute path', () => {
		expect(styleInputName(input, scratch)).toBe('app/native-style-input/index.json');
		expect(styleInputName(input, join(scratch, 'dragon'))).toBe(input);
		expect(styleInputName(join(scratch, '..x', 'a.json'), scratch)).toBe('..x/a.json');
	});

	test('is the same for the same input at the same place in another checkout, and not at another place', () => {
		const other = join(scratch, 'other');
		const moved = join(other, 'app', 'native-style-input', 'index.json');
		write(moved, inputText());
		write(join(other, 'app', 'styles', 'fonts', 'Face.woff2'), 'font bytes');
		write(join(other, 'app', 'public', 'photo.png'), 'image bytes');
		const here = styleExportKey(input, dragon, true, {}, machine, scratch);
		expect(styleExportKey(moved, dragon, true, {}, machine, other)).toBe(here);
		expect(styleExportKey(moved, dragon, true, {}, machine, scratch)).not.toBe(here);
	});

	test('is not given for a Dragon checkout with uncommitted changes', () => {
		write(join(dragon, 'engine.ts'), 'b');
		expect(styleExportKey(input, dragon, true)).toBeUndefined();
		write(join(dragon, 'untracked.ts'), 'c');
		git('checkout', '-q', '--', 'engine.ts');
		expect(styleExportKey(input, dragon, true)).toBeUndefined();
	});
});
