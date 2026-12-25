import { expect, test } from 'vitest';
import asyncPage from '../../../../website/pages/concepts/async.mdx?raw';
import conditionalsPage from '../../../../website/pages/concepts/conditionals.mdx?raw';
import base from '../concept-docs/async/base.ts?raw';
import claw from '../concept-docs/async/claw.tsrx?raw';
import corridor from '../concept-docs/async/corridor.tsrx?raw';
import machine from '../concept-docs/async/machine.ts?raw';
import park from '../concept-docs/async/park.tsrx?raw';
import rooms from '../concept-docs/async/rooms.ts?raw';
import steer from '../concept-docs/async/steer.ts?raw';
import walk from '../concept-docs/async/walk.ts?raw';
import walkie from '../concept-docs/async/walkie.tsrx?raw';
import battle from '../concept-docs/conditionals/battle.tsrx?raw';
import bossFight from '../concept-docs/conditionals/boss-fight.tsrx?raw';
import fight from '../concept-docs/conditionals/fight.ts?raw';
import lava from '../concept-docs/conditionals/lava.tsrx?raw';
import rules from '../concept-docs/conditionals/rules.ts?raw';
import { blocksOf } from '../concept-docs/page-blocks.ts';

// The two pages' examples are the files async-examples.test.ts and conditionals-examples.test.ts run, shown whole; only park.tsrx's dog.ts is not on its page.
const shown = {
	Async: {
		page: asyncPage,
		files: {
			'park.tsrx': park,
			'corridor.tsrx': corridor,
			'rooms.ts': rooms,
			'walk.ts': walk,
			'walkie.tsrx': walkie,
			'base.ts': base,
			'claw.tsrx': claw,
			'machine.ts': machine,
			'steer.ts': steer,
		},
	},
	Conditionals: {
		page: conditionalsPage,
		files: {
			'lava.tsrx': lava,
			'boss-fight.tsrx': bossFight,
			'fight.ts': fight,
			'battle.tsrx': battle,
			'rules.ts': rules,
		},
	},
};

for (const [title, { page, files }] of Object.entries(shown)) {
	for (const [name, source] of Object.entries(files))
		test(`the ${title} page shows ${name} exactly as tested`, () => {
			expect(blocksOf(page, name.endsWith('.tsrx') ? 'tsrx' : 'ts', name)).toEqual([source]);
		});

	test(`every named file of the ${title} page is tested`, () => {
		const named = [...page.matchAll(/^```tsr?x? title="([^"]+\.tsr?x?)"$/gm)].map(([, name]) => name);
		expect(named).toEqual(Object.keys(files));
	});
}
