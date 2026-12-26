import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { type AppSource, buildShowcase, showcaseSourcesPresent, sources } from './showcase-data.ts';
import { showcaseApps } from '../components/docs/showcase/apps.data.ts';
import { showcaseSketches } from './showcase-sketch.ts';

const website = resolve(import.meta.dirname, '..');
const source = resolve(process.env.MARKLESS_MIGRATE_DIR ?? resolve(website, '../../markless-migrate'));
const present = showcaseSourcesPresent(source);

describe('migrate showcase data', () => {
	// The markless-migrate checkout lives beside this repo on the machines that regenerate it; CI has no copy.
	it.skipIf(!present)('matches what scripts/showcase-data.ts builds from the markless-migrate checkout', () => {
		expect(showcaseApps).toEqual(buildShowcase(source));
	});

	it('has the card sketches committed exactly as scripts/showcase-sketch.ts draws them', () => {
		const dir = resolve(website, 'public/showcase/sketch');
		const files = showcaseSketches(showcaseApps);
		expect(readdirSync(dir).sort()).toEqual([...files.keys()].sort());
		for (const [name, text] of files) expect(readFileSync(resolve(dir, name), 'utf8'), name).toBe(text);
	});

	it('has a screenshot and a unique slug for every app, and no screenshot for an app it does not list', () => {
		const slugs = showcaseApps.map((app) => app.slug);
		expect(new Set(slugs).size).toBe(slugs.length);
		for (const app of showcaseApps) expect(existsSync(resolve(website, 'public', app.shot.slice(1))), app.shot).toBe(true);
		const shots = readdirSync(resolve(website, 'public/showcase')).filter((name) => name.endsWith('.webp'));
		expect(shots.sort()).toEqual(showcaseApps.map((app) => app.shot.slice('/showcase/'.length)).sort());
	});
});

describe('the figure checks', () => {
	const root = mkdtempSync(resolve(tmpdir(), 'showcase-log-'));
	afterAll(() => rmSync(root, { recursive: true, force: true }));
	const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
	git('init', '-q');
	writeFileSync(
		resolve(root, 'LOG.md'),
		['# Migration log: Example (React 19) to Markless', '', '## Every route (2026-10-18)', '', 'Routes on the new app: 40 of 42.', ''].join('\n'),
	);
	git('add', 'LOG.md');
	git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'log');
	const commit = git('rev-parse', '--short', 'HEAD');
	const base: AppSource = {
		...sources[0]!,
		log: 'LOG.md',
		commit,
		builtWith: { text: 'React', quote: 'Example (React 19)' },
		pages: { moved: 40, total: 42, heading: '## Every route (2026-10-18)', quote: 'Routes on the new app: 40 of 42.' },
		checks: [],
		javascript: null,
		left: { text: 'Two pages are left.', heading: '## Every route (2026-10-18)', quote: '40 of 42' },
		original: null,
		originalRepo: null,
		licence: null,
	};

	it('reads a figure, its day and its source from the quoted line', () => {
		const [app] = buildShowcase(root, [base]);
		expect(app!.pages).toEqual({
			moved: 40,
			total: 42,
			on: '2026-10-18',
			source: { file: 'LOG.md', commit, heading: '## Every route (2026-10-18)', quote: 'Routes on the new app: 40 of 42.' },
		});
		expect(app!.links.log).toContain(`/blob/${commit}/LOG.md`);
	});

	it('refuses a number the quote does not hold, a quote not in the log, and a heading it does not sit under', () => {
		expect(() => buildShowcase(root, [{ ...base, pages: { ...base.pages!, moved: 41 } }])).toThrow(/states 41/);
		expect(() => buildShowcase(root, [{ ...base, pages: { ...base.pages!, quote: '41 of 42' } }])).toThrow(/is not in LOG.md/);
		expect(() => buildShowcase(root, [{ ...base, pages: { ...base.pages!, heading: '## Later (2026-12-01)' } }])).toThrow(
			/sits under/,
		);
		expect(() => buildShowcase(root, [{ ...base, left: { ...base.left, text: '3 pages are left.' } }])).toThrow(/states 3/);
	});
});
