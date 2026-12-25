// The Markless packages as the Packages page tells them, one ink character each; the jobs, commands and groups are the page's own words.
import { INK_PATH } from '../../docs/code/ink-paths.ts';

export type Get = 'install' | 'along';
export type Kind = 'app' | 'tool';

export interface Member {
	readonly key: number;
	readonly name: string;
	/** `@markless/`, or nothing for create-markless. */
	readonly scope: string;
	readonly short: string;
	readonly art: string;
	/** Who the character is, for the portrait's alt text. */
	readonly who: string;
	readonly job: string;
	readonly get: Get;
	readonly kind: Kind;
	/** The install line, or what the back says instead. */
	readonly command: string;
	readonly note: string;
	readonly href: string;
}

const ALONG = 'Comes along with core. You never import it.';

const PEOPLE = [
	['@markless/core', 'core', 'a coffee mug flexing one arm', 'Every app needs it: state, computed, render() and the Vite plugin.', 'install', 'app', 'npm install @markless/core', '', ''],
	['@markless/router', 'router', 'a mole in a miner’s lamp, up out of its hole by a signpost', 'Add it for an app with pages: file routes, Link and server rendering through Nitro.', 'install', 'app', 'npm install @markless/router', '', ''],
	['create-markless', 'create', 'a stork flying in with a new app in a bundle', 'Starts a new app with core, router and compiler already in it.', 'install', 'tool', 'npm create markless@latest my-app', '', '/reference/cli'],
	['@markless/typescript-plugin', 'typescript-plugin', 'a badger in reading glasses holding a red pencil', 'Lets your editor read .tsrx files: colors, hovers and red lines.', 'install', 'tool', 'npm install -D @markless/typescript-plugin', '', '/tooling/editor-setup'],
	['@markless/vitest-browser', 'vitest-browser', 'a dazed crash-test dummy giving a thumbs up', 'Tests a component in a real browser with render() and renderSSR().', 'install', 'tool', 'npm install -D @markless/vitest-browser', '', '/tooling/testing'],
	['@markless/analyzer', 'analyzer', 'a bloodhound in a checked cap, one eye huge through a magnifying glass', 'Checks a running app for console errors, requests, event wiring and JavaScript budgets.', 'install', 'tool', 'npm install -D @markless/analyzer', '', ''],
	['@markless/ui', 'ui', 'a headless dress form in a waistcoat with a tape measure round its neck', 'Headless, accessible UI components.', 'install', 'app', 'npm install @markless/ui', '', '/ui'],
	['@markless/compiler', 'compiler', 'a beaver in a hard hat unrolling a plan', 'Reads .tsrx files and plans the state, the updates and the code each event runs.', 'along', 'tool', '', 'Comes along with core. A new app also lists it, for your editor.', ''],
	['@markless/bundler', 'bundler', 'a kangaroo with a parcel, the beaver riding in its pouch', 'Runs the compiler inside Vite and Rolldown.', 'along', 'tool', '', ALONG, ''],
	['@markless/web', 'web', 'a spider weaving its web in the shape of a web page', 'The render code behind render() in the browser and renderToString() for HTML.', 'along', 'app', '', ALONG, ''],
	['@markless/runtime', 'runtime', 'a squirrel with full cheeks holding an acorn', 'Keeps state: reads, writes and computed updates.', 'along', 'app', '', ALONG, ''],
	['@markless/serializer', 'serializer', 'a tortoise carrying a tagged travel trunk on its shell', 'The format for the state and page data that travel with rendered HTML.', 'along', 'app', '', ALONG, ''],
] as const;

export const CAST: readonly Member[] = PEOPLE.map(([name, art, who, job, get, kind, command, note, href], key) => ({
	key,
	name,
	scope: name.startsWith('@markless/') ? '@markless/' : '',
	short: name.replace('@markless/', ''),
	art: `${INK_PATH}packages-roster-${art}.svg`,
	who,
	job,
	get,
	kind,
	command,
	note,
	href,
}));

export const NOBODY = `${INK_PATH}packages-roster-tumbleweed.svg`;
export const GROUND = `${INK_PATH}packages-roster-ground.svg`;
export const CORNER = `${INK_PATH}packages-roster-corner.svg`;

export const GETS = [
	{ value: 'any', label: 'Any' },
	{ value: 'install', label: 'You install it' },
	{ value: 'along', label: 'It comes along' },
] as const;

export const KINDS = [
	{ value: 'any', label: 'Any' },
	{ value: 'app', label: 'Part of your app' },
	{ value: 'tool', label: 'A tool you use' },
] as const;

export const tagOf = (member: Member) =>
	(member.get === 'install' ? 'You install it' : 'Comes along') + ' · ' + (member.kind === 'app' ? 'in your app' : 'a tool');

/** Each member's slot among those that match, or -1 for those that do not. */
export function slots(query: string, get: string, kind: string): number[] {
	const words = query.trim().toLowerCase().split(/\s+/).filter((word) => word !== '');
	let next = 0;
	return CAST.map((member) => {
		const text = (member.name + ' ' + member.job).toLowerCase();
		const fits = (get === 'any' || member.get === get) && (kind === 'any' || member.kind === kind) && words.every((word) => text.includes(word));
		return fits ? next++ : -1;
	});
}
