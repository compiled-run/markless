import { expect, test } from 'vitest';
import { behaviorsSourceReference } from '../src/behaviors-source.ts';
import { marklessClient } from '../src/rolldown.ts';
import { callBuildStart, callTransform } from './helpers.ts';

const installsLoader = "globalThis.__marklessBehaviors ??= () => import('@markless/web/fns/behaviors');";

async function behaviorsModule(name: string, source: string): Promise<string> {
	const plugin = marklessClient({ executionLog: 'never' });
	callBuildStart(plugin, { cwd: '/workspace/app' });
	const id = behaviorsSourceReference(`/workspace/app/${name}.tsui`);
	const result = (await callTransform(plugin, source, id)) as { code: string };
	return result.code.trim();
}

test.each([
	{
		name: 'Chart',
		source: `import { state } from '@markless/core'; function draw(value: number) { return () => {}; } export default function Chart() @{ let total = state(1); <canvas attach={draw(total)} /> }`,
	},
	{
		name: 'Reveal',
		source: `export default function Reveal() @{ <section onVisible={() => {}}>shown</section> }`,
	},
])('$name answers the behavior runtime loader and nothing else', async ({ name, source }) => {
	expect(await behaviorsModule(name, source)).toBe(installsLoader);
});

test('an island with neither attach nor onVisible answers an empty module', async () => {
	const source = `import { state } from '@markless/core'; export default function Counter() @{ let count = state(0); <button onClick={() => count++}>{count}</button> }`;
	expect(await behaviorsModule('Counter', source)).toBe('export {};');
});

test('an island whose attach calls a callback prop answers the runtime that can run callbacks', async () => {
	const source = `import { state } from '@markless/core'; function Watch({ onSeen }) @{ <i attach={(el) => { el.addEventListener('ping', () => onSeen()); }}>w</i> } export default function Page() @{ let seen = state(0); <p><Watch onSeen={() => seen++} />{seen}</p> }`;
	expect(await behaviorsModule('Page', source)).toBe(
		"globalThis.__marklessBehaviors = () => import('@markless/web/fns/behavior-callbacks');",
	);
});

test('an island with storage() answers the storage loader and nothing else', async () => {
	const source = `import { storage } from '@markless/core'; export default function Lamp() @{ let lamp = storage('lamp', 'off'); <button onClick={() => (lamp = 'on')}>{lamp}</button> }`;
	expect(await behaviorsModule('Lamp', source)).toBe(
		"globalThis.__marklessStoragePlane ??= () => import('@markless/web/fns/storage-plane');",
	);
});
