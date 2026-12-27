import { expect, test } from 'vitest';
import { PACK_RESIDENT } from '../../web/src/fns/resident-load.ts';
import { RESIDENT_LOADER_SOURCE, rewriteLoads } from '../src/resident-loads-plugin.ts';

const resolve = async (specifier: string) => (specifier.startsWith('./') ? `/app/${specifier.slice(2)}` : undefined);

test('each import() of a module the server knows goes through the resident loader, on its own line', async () => {
	const code = `const text = "import('./no.ts')";\nconst a = () => import('./a.ts');\nconst b = () => import(a);\nconst c = () => import('gone');\nimport('./d.ts').then(a);\n`;
	const lines = (await rewriteLoads(code, resolve)).split('\n');
	expect(lines.slice(0, 5)).toEqual([
		`const text = "import('./no.ts')";`,
		`const a = () => __marklessResidentLoad("/app/a.ts", () => import('./a.ts'));`,
		'const b = () => import(a);',
		`const c = () => import('gone');`,
		`__marklessResidentLoad("/app/d.ts", () => import('./d.ts')).then(a);`,
	]);
	expect(lines.join('\n')).toContain('import { residentLoad as __marklessResidentLoad } from');
});

test('a module without such an import() stays as it is', async () => {
	const code = `const text = "import('./no.ts')";\n`;
	expect(await rewriteLoads(code, resolve)).toBe(code);
});

test('a module answers at once after it arrived, and a failed load is asked again', async () => {
	const { residentLoad } = await import(`data:text/javascript,${encodeURIComponent(RESIDENT_LOADER_SOURCE)}`);
	let asked = 0;
	const load = () => (++asked === 1 ? Promise.reject(new Error('offline')) : Promise.resolve({ asked }));
	const resident = (loading: object) => (loading as { [PACK_RESIDENT]?: () => unknown })[PACK_RESIDENT]?.();
	await expect(residentLoad('/app/late.ts', load)).rejects.toThrow('offline');
	const second = residentLoad('/app/late.ts', load);
	expect(resident(second)).toBeUndefined();
	const module = await second;
	const third = residentLoad('/app/late.ts', load);
	expect(resident(third)).toBe(module);
	expect(await third).toBe(module);
	expect(asked).toBe(2);
});
