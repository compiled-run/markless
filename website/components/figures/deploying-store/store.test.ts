import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { NAME, OWNED, PLAYERS, STUCK, gamesOn, said } from './model.ts';

const page = readFileSync(new URL('../../../pages/router/deploying.mdx', import.meta.url), 'utf8');

describe('the game store and its library', () => {
	it('gives each player their own games while the library is made per visit', () => {
		for (const who of PLAYERS) expect(gamesOn(who, false)).toEqual(OWNED[who]);
		expect(new Set(PLAYERS.map((who) => OWNED[who].join())).size).toBe(PLAYERS.length);
	});

	it('gives everyone the empty library the build made once it is a ready file', () => {
		for (const who of PLAYERS) expect(gamesOn(who, true)).toEqual([]);
		expect(said('bo', true)).toContain('signed in as nobody');
		expect(said('kit', false)).toContain(NAME.kit);
		expect(STUCK).toContain('build time');
	});

	it('is on the Deploying page under its own heading', () => {
		expect(page).toContain("import GameStore from '../../components/figures/deploying-store/store.tsrx';");
		expect(page.indexOf('## Build a page once when it is the same for everyone')).toBeLessThan(page.indexOf('<GameStore />'));
	});
});
