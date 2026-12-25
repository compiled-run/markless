import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeGT } from 'gt-i18n';
import { type AddFacts, type AddHost, type AddView, type Listing, NO_ADD, openAddProject } from '../lib/add-project.ts';

void initializeGT({ defaultLocale: 'en', locales: ['en'] });

const FACTS: AddFacts = {
	platform: 'MacIntel',
	startFolder: '~/',
	newRoot: '/Users/me/new',
	hasOwnerFolders: false,
	openFolder: '',
	sources: [
		{ kind: 'url', missing: '' },
		{ kind: 'github', missing: 'Install gh.' },
	],
};
const folder = (parent: string, name: string) => ({ name, fullPath: `${parent}/${name}` });
const DISK: Readonly<Record<string, Listing>> = {
	'~/': { path: '/Users/me', folders: ['.cache', 'code', 'music'].map((name) => folder('/Users/me', name)) },
	'~/code/': { path: '/Users/me/code', folders: ['app', 'app-two', 'site'].map((name) => folder('/Users/me/code', name)) },
};

function open(changed: Partial<AddHost> = {}, facts: Partial<AddFacts> = {}) {
	const done: string[] = [];
	const problems: string[] = [];
	const say = (what: string) => (...words: string[]) => {
		done.push([what, ...words].join(' '));
		return Promise.resolve(true);
	};
	let view!: AddView;
	const host: AddHost = {
		facts: () => ({ ...FACTS, ...facts }),
		browse: (path) => Promise.resolve(DISK[path] ?? null),
		find: () => Promise.resolve(null),
		add: say('add'),
		create: say('create'),
		clone: say('clone'),
		onProblem: (problem) => problems.push(`${problem.title}: ${problem.note}`),
		...changed,
	};
	const session = openAddProject(host, (next) => (view = next));
	session.tell();
	return { session, done, problems, view: () => view, titles: () => view.rows.map((row) => row.title) };
}
const idle = () => new Promise((resolve) => setTimeout(resolve));

test('it starts with where a project can come from, and says why a host cannot be used', () => {
	const { view, titles } = open();
	assert.deepEqual(titles(), ['New project', 'Local folder', 'Git URL', 'GitHub repository']);
	assert.equal(view().rows.at(-1)?.missing, 'Install gh.');
	assert.equal(view().heading, 'Sources');
	assert.deepEqual(open({}, { newRoot: '' }).titles()[0], 'Local folder');
});

test('what stands there before the server answers is what a common server answers', () => {
	const { view } = open({}, { sources: FACTS.sources.map((source) => ({ ...source, missing: '' })) });
	assert.deepEqual(NO_ADD.rows, view().rows);
	assert.equal(NO_ADD.heading, view().heading);
});

test('a folder is found by its name, opened, left again and added', async () => {
	const { session, view, titles, done } = open();
	await session.pick('folder');
	assert.equal(view().query, '~/');
	assert.deepEqual(titles(), ['code', 'music']);
	assert.equal(view().submit?.label, 'Add');
	session.type('~/co');
	assert.deepEqual(titles(), ['code']);
	assert.equal(view().takesTab, true);
	session.complete();
	await idle();
	assert.equal(view().query, '~/code/');
	assert.deepEqual(titles(), ['..', 'app', 'app-two', 'site']);
	await session.pick('up');
	assert.equal(view().query, '~/');
	session.type('~/code');
	assert.equal(view().submit?.label, 'Add');
	assert.equal(await session.enter(false), true);
	assert.deepEqual(done, ['add /Users/me/code']);
});

test('a folder that is not there is made, and says so on the button', async () => {
	const { session, view, done } = open();
	await session.pick('folder');
	session.type('~/fresh');
	assert.equal(view().submit?.label, 'Create & Add');
	await session.enter(false);
	assert.deepEqual(done, ['add ~/fresh']);
});

test('Tab takes what several folders share, and with the arrow keys Enter opens the row', async () => {
	const { session, view } = open();
	await session.pick('folder');
	session.type('~/code/');
	await idle();
	session.type('~/code/a');
	session.complete();
	assert.equal(view().query, '~/code/app');
	session.type('~/');
	session.move(1);
	assert.equal(view().at, 'folder:/Users/me/code');
	assert.equal(view().submit?.needsModifier, true);
	assert.equal(await session.enter(false), false);
	assert.equal(view().query, '~/code/');
	session.move(-1);
	assert.equal(view().at, 'folder:/Users/me/code/site');
});

test('the rows of the folder left stay until the next one is read, and a later press wins', async () => {
	let answer!: (listing: Listing) => void;
	const { session, view, titles } = open({ browse: (path) => (path === '~/code/' ? new Promise((resolve) => (answer = resolve)) : Promise.resolve(DISK[path] ?? null)) });
	await session.pick('folder');
	const opening = session.pick('folder:/Users/me/code');
	assert.equal(view().pending, 'folder:/Users/me/code');
	assert.deepEqual(titles(), ['code', 'music']);
	session.type('~/mu');
	answer(DISK['~/code/']!);
	await opening;
	assert.equal(view().query, '~/mu');
	assert.equal(view().pending, '');
});

test('while a typed folder is read it says so instead of looking empty', async () => {
	const { session, view } = open({ browse: () => new Promise(() => {}) });
	session.type('~/');
	assert.equal(view().note, 'Loading folders...');
	assert.equal(view().submit?.label, 'Add');
});

test('a clone keeps its own folder name while its place is picked', async () => {
	const { session, view, titles, done } = open();
	await session.pick('url');
	assert.equal(view().submit?.isReady, false);
	session.type('https://example.com/someone/thing.git');
	assert.equal(await session.enter(false), false);
	await idle();
	assert.equal(view().query, '~/thing');
	assert.deepEqual(titles(), ['code', 'music']);
	assert.equal(view().heading, 'Select where to clone');
	assert.equal(view().submit?.label, 'Create & Clone');
	await session.pick('folder:/Users/me/code');
	assert.equal(view().query, '~/code/thing');
	assert.equal(await session.enter(false), true);
	assert.deepEqual(done, ['clone https://example.com/someone/thing.git ~/code/thing']);
});

test('a repository is looked up first; typing on forgets the answer', async () => {
	let answer!: (found: { value: { name: string; url: string; remoteUrl: string } }) => void;
	const { session, view, problems } = open({ find: () => new Promise((resolve) => (answer = resolve)) }, { sources: [{ kind: 'github', missing: '' }] });
	await session.pick('github');
	session.type('someone/');
	await session.submit();
	assert.equal(problems.length, 1);
	const found = { value: { name: 'someone/thing', url: 'https://example.com/someone/thing', remoteUrl: 'git@example.com:someone/thing.git' } };
	session.type('someone/thing');
	const first = session.submit();
	assert.equal(view().submit?.label, 'Working');
	session.type('someone/things');
	answer(found);
	await first;
	assert.equal(view().step, 'repository');
	const second = session.submit();
	answer(found);
	await second;
	assert.equal(view().step, 'destination');
	assert.deepEqual([view().heading, view().note], ['Select where to clone', '']);
	assert.equal(view().summary?.title, 'someone/thing');
});

test('a new project says where it goes and is made once', async () => {
	let finish!: (isThere: boolean) => void;
	let made = 0;
	const { session, view } = open({
		create: () => {
			made += 1;
			return new Promise((resolve) => (finish = resolve));
		},
	});
	await session.pick('name');
	assert.equal(view().summary?.note, 'Goes in /Users/me/new');
	session.type('My thing');
	assert.equal(view().summary?.note, 'Creates /Users/me/new/my-thing');
	const making = session.enter(false);
	assert.equal(view().submit?.label, 'Creating');
	assert.equal(await session.enter(false), false);
	finish(true);
	assert.equal(await making, true);
	assert.equal(made, 1);
});

test('emptying a path goes back to the sources; there is nothing behind those', async () => {
	const { session, view } = open();
	await session.pick('folder');
	session.type('');
	assert.equal(view().step, 'sources');
	assert.equal(session.back(), false);
});

test('a relative path needs an open project', async () => {
	const { session, view, problems } = open();
	session.type('./app');
	assert.equal(view().note, 'Relative paths require an active project.');
	assert.equal(view().submit?.isReady, false);
	assert.equal(await session.submit(), false);
	assert.equal(problems.length, 1);
});
