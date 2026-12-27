import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

// The first press of a served page: the guard has to be answered before the handler's code is there.
export const guardedByProp: FoundDefects = {
	files: {
		'lib/guarded.tsui': `type Say = (text: string) => void;
export function Go({ name, on, onSay }: { name: string; on: boolean; onSay: Say }) @{
	<a class={name} href="#left" onClick={(event) => { if (on) { event.preventDefault(); onSay(name); } }}>{name}</a>
}
export function Handed({ on, onSay }: { on: boolean; onSay: Say }) @{ <Go name="handed" on={on} onSay={onSay} /> }
export function Inner({ name, on, onSay }: { name: string; on: boolean; onSay: Say }) @{
	<div onClick={() => onSay('outer')}>
		<button class={name} onClick={(event) => { if (on) event.stopPropagation(); onSay(name); }}>{name}</button>
	</div>
}
export function Optional({ name, onSay }: { name: string; onSay?: Say }) @{
	<a class={name} href="#left" onClick={(event) => { if (onSay) { event.preventDefault(); onSay(name); } }}>{name}</a>
}`,
		'pages/guarded-by-prop.tsui': `import { state } from '@markless/core';
import { Go, Handed, Inner, Optional } from '../lib/guarded.tsui';
export default function Page() @{
	let rows = state([{ name: 'ann', done: false }, { name: 'bob', done: true }]);
	let picked = state(2);
	let log = state<string[]>([]);
	const say = (text: string) => { log = [...log, text]; };
	<main>
		<output>{log.join()}</output>
		<button class="next" onClick={() => { picked++; }}>next</button>
		@for (const row of rows; key row.name) { <Go name={row.name} on={row.done} onSay={(text) => say(text)} /> }
		<Go name="always" on={true} onSay={(text) => say(text)} />
		<Go name="worked" on={picked === 2} onSay={(text) => say(text)} />
		<Handed on={true} onSay={(text) => say(text)} />
		@if (picked === 2) { <Go name="opened" on={true} onSay={(text) => say(text)} /> }
		<Inner name="stops" on={true} onSay={(text) => say(text)} />
		<Inner name="passes" on={false} onSay={(text) => say(text)} />
		<Optional name="given" onSay={(text) => say(text)} />
		<Optional name="missing" />
	</main>
}`,
	},
	tests({ visit }) {
		for (const [name, said, hash] of [
			['ann', '', '#left'],
			['bob', 'bob', ''],
			['always', 'always', ''],
			['worked', 'worked', ''],
			['handed', 'handed', ''],
			['opened', 'opened', ''],
			['stops', 'stops', ''],
			['passes', 'passes,outer', ''],
			['given', 'given', ''],
			['missing', '', '#left'],
		] as const)
			test(`the first press obeys a guard on a prop: ${name}`, async () => {
				await visit('/guarded-by-prop', async (page) => {
					await page.locator(`.${name}`).click();
					await expect.poll(() => page.locator('output').innerText()).toBe(said);
					expect(new URL(page.url()).hash).toBe(hash);
				});
			});
		test('a guard on a worked-out prop follows the value after a write', async () => {
			await visit('/guarded-by-prop', async (page) => {
				await page.locator('.next').click();
				await page.locator('.opened').waitFor({ state: 'detached' });
				await page.locator('.worked').click();
				await expect.poll(() => new URL(page.url()).hash).toBe('#left');
				expect(await page.locator('output').innerText()).toBe('');
			});
		});
	},
};
