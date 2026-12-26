import { expect, test } from 'vitest';
import page from '../../../../website/pages/concepts/async.mdx?raw';
import conditionalsPage from '../../../../website/pages/concepts/conditionals.mdx?raw';
import profile from '../concept-docs/profile.tsui?raw';
import ticker from '../concept-docs/ticker.tsui?raw';
import citySearch from './city-search.tsui?raw';
import feed from './feed.tsui?raw';
import inbox from './inbox.tsui?raw';
import mugs from './mugs.tsui?raw';
import mugsHelpers from './mugs.ts?raw';
import nickname from './nickname.tsui?raw';
import nicknameHelpers from './nickname.ts?raw';
import oneSave from './one-save.tsui?raw';
import orders from './orders.tsui?raw';
import parcel from './parcel.tsui?raw';
import pause from './pause.ts?raw';
import retry from './retry.ts?raw';
import retryCounted from './retry-counted.ts?raw';
import backoff from './backoff.tsui?raw';
import returning from './returning.ts?raw';
import scores from './scores.tsui?raw';
import timeout from './timeout.tsui?raw';
import track from './track.ts?raw';

// The Async and Conditionals pages' examples are these tested files, shown whole; only the fetch stand-ins beside them differ.
const shown: ReadonlyArray<readonly [name: string, language: string, source: string, times: number, mdx?: string]> = [
	['mugs.tsui', 'tsrx', mugs, 1],
	['mugs.ts', 'ts', mugsHelpers, 1],
	['backoff.tsui', 'tsrx', backoff, 1],
	['retry.ts', 'ts', retry, 1],
	['retry-counted.ts', 'ts', retryCounted, 1],
	['inbox.tsui', 'tsrx', inbox, 1],
	['returning.ts', 'ts', returning, 1],
	['timeout.tsui', 'tsrx', timeout, 1],
	['orders.tsui', 'tsrx', orders, 1],
	['scores.tsui', 'tsrx', scores, 1],
	['track.ts', 'ts', track, 1],
	['parcel.tsui', 'tsrx', parcel, 1],
	['feed.tsui', 'tsrx', feed, 1],
	['city-search.tsui', 'tsrx', citySearch, 1],
	['pause.ts', 'ts', pause, 1],
	['nickname.tsui', 'tsrx', nickname, 1],
	['nickname.ts', 'ts', nicknameHelpers, 1],
	['one-save.tsui', 'tsrx', oneSave, 1],
	['profile.tsui', 'tsrx', profile, 1],
	['ticker.tsui', 'tsrx', ticker, 1, conditionalsPage],
];

for (const [name, language, source, times, mdx = page] of shown) {
	test(`the ${mdx === page ? 'Async' : 'Conditionals'} page shows ${name} exactly as tested`, () => {
		const fence = `\`\`\`${language} title="${name}"\n`;
		const blocks = mdx.split(fence).slice(1).map((rest) => rest.slice(0, rest.indexOf('```\n')));
		expect(blocks).toEqual(Array.from({ length: times }, () => source));
	});
}
