import { expect, test } from 'vitest';
import asyncPage from '../../../../website/pages/concepts/async.mdx?raw';
import conditionalsPage from '../../../../website/pages/concepts/conditionals.mdx?raw';
import base from '../concept-docs/async/base.ts?raw';
import claw from '../concept-docs/async/claw.tsui?raw';
import corridor from '../concept-docs/async/corridor.tsui?raw';
import machine from '../concept-docs/async/machine.ts?raw';
import park from '../concept-docs/async/park.tsui?raw';
import rooms from '../concept-docs/async/rooms.ts?raw';
import steer from '../concept-docs/async/steer.ts?raw';
import walk from '../concept-docs/async/walk.ts?raw';
import walkie from '../concept-docs/async/walkie.tsui?raw';
import battle from '../concept-docs/conditionals/battle.tsui?raw';
import bossFight from '../concept-docs/conditionals/boss-fight.tsui?raw';
import fight from '../concept-docs/conditionals/fight.ts?raw';
import lava from '../concept-docs/conditionals/lava.tsui?raw';
import rules from '../concept-docs/conditionals/rules.ts?raw';
import { blocksOf } from '../concept-docs/page-blocks.ts';

// The two pages' examples are the files async-examples.test.ts and conditionals-examples.test.ts run, shown whole; only park.tsui's dog.ts is not on its page.
const shown = {
	Async: {
		page: asyncPage,
		files: {
			'park.tsui': park,
			'corridor.tsui': corridor,
			'rooms.ts': rooms,
			'walk.ts': walk,
			'walkie.tsui': walkie,
			'base.ts': base,
			'claw.tsui': claw,
			'machine.ts': machine,
			'steer.ts': steer,
		},
	},
	Conditionals: {
		page: conditionalsPage,
		files: {
			'lava.tsui': lava,
			'boss-fight.tsui': bossFight,
			'fight.ts': fight,
			'battle.tsui': battle,
			'rules.ts': rules,
		},
	},
};

for (const [title, { page, files }] of Object.entries(shown)) {
	for (const [name, source] of Object.entries(files))
		test(`the ${title} page shows ${name} exactly as tested`, () => {
			expect(blocksOf(page, name.endsWith('.tsui') ? 'tsui' : 'ts', name)).toEqual([source]);
		});

	test(`every named file of the ${title} page is tested`, () => {
		const named = [...page.matchAll(/^```ts(?:ui)? title="([^"]+\.ts(?:ui)?)"$/gm)].map(([, name]) => name);
		expect(named).toEqual(Object.keys(files));
	});
}
