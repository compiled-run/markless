// Guards the yardstick apps against a Dragon change that breaks them, for Dragon's full test and Markless pin bumps:
//   node packages/mobile/apps/guard.ts measure [--pages notes,shop] [--whole notes,shop] --out <report.json>
//   node packages/mobile/apps/guard.ts check --record <record.json> [--out <result.json>] <report.json>...
// `measure` counts each app's pages that compile with their styles (measure.ts --styles, with MARKLESS_DRAGON_DIR) and
// builds each app whole as the phone runner does (both payloads and the whole-app style export, no phone). `check` fails
// when an app has fewer such pages than the record, or a whole-app build the record says passes now fails. `check` imports
// nothing outside node:, so it runs without an install.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { ScreenResult } from './measure.ts';

export type PagesReport = {
	readonly count: number;
	readonly of: number;
	readonly seconds: number;
	readonly notCounted: ReadonlyArray<{ readonly route: string; readonly why: string }>;
};

export type WholeReport = {
	readonly builds: boolean;
	readonly seconds: number;
	readonly error?: string;
};

export type GuardReport = {
	readonly markless: string;
	readonly dragon: string;
	readonly pages: Readonly<Record<string, PagesReport>>;
	readonly whole: Readonly<Record<string, WholeReport>>;
};

/** The numbers a change must keep: pages that compile with their styles, and whether each app builds whole. */
export type GuardRecord = {
	readonly pages: Readonly<Record<string, number>>;
	readonly whole: Readonly<Record<string, boolean>>;
};

function whyNotCounted(screen: ScreenResult): string {
	if (screen.refusals.length > 0)
		return screen.refusals.map((refusal) => `${refusal.code}: ${refusal.message}`).join('; ');
	if (screen.styled === null) return 'no style export (the page has no styles)';
	return typeof screen.styled === 'string' ? screen.styled : 'it does not build';
}

/** A page counts when it builds, has no refusal and Dragon made its style export. */
export function pagesReport(screens: ReadonlyArray<ScreenResult>, seconds: number): PagesReport {
	const counts = (screen: ScreenResult) =>
		screen.builds && screen.styled === true && screen.refusals.length === 0;
	return {
		count: screens.filter(counts).length,
		of: screens.length,
		seconds,
		notCounted: screens
			.filter((screen) => !counts(screen))
			.map((screen) => ({ route: screen.route, why: whyNotCounted(screen) })),
	};
}

const firstLines = (text: string) => text.split('\n').slice(0, 3).map((line) => line.trim()).join('; ');

export function checkReports(
	record: GuardRecord,
	reports: ReadonlyArray<GuardReport>,
): { readonly failures: string[]; readonly raises: string[] } {
	const failures: string[] = [];
	const raises: string[] = [];
	const one = <T>(app: string, part: 'pages' | 'whole', what: string): T | undefined => {
		const found = reports.flatMap((report) => (app in report[part] ? [report[part][app] as T] : []));
		if (found.length === 0) failures.push(`${app}: no report ${what}`);
		if (found.length > 1) failures.push(`${app}: two reports ${what}`);
		return found.length === 1 ? found[0] : undefined;
	};
	for (const [app, recorded] of Object.entries(record.pages)) {
		const pages = one<PagesReport>(app, 'pages', 'counted its pages');
		if (pages === undefined) continue;
		if (pages.count < recorded) {
			const why = pages.notCounted.map((page) => `${page.route}: ${page.why}`).join('; ');
			failures.push(`${app}: ${pages.count} of ${pages.of} pages compile, the record is ${recorded} (${why})`);
		} else if (pages.count > recorded)
			raises.push(`${app}: ${pages.count} of ${pages.of} pages compile (recorded: ${recorded})`);
	}
	for (const [app, recorded] of Object.entries(record.whole)) {
		const whole = one<WholeReport>(app, 'whole', 'built the whole app');
		if (whole === undefined) continue;
		if (recorded && !whole.builds)
			failures.push(
				`${app}: the whole-app build fails, the record is that it builds (${firstLines(whole.error ?? '')})`,
			);
		else if (!recorded && whole.builds)
			raises.push(`${app}: the whole-app build now passes (recorded: fails)`);
	}
	return { failures, raises };
}

const commitOf = (dir: string) =>
	execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

const appList = (value: string | undefined) => (value === undefined || value === '' ? [] : value.split(','));

async function measure(pagesOf: string[], wholeOf: string[]): Promise<GuardReport> {
	const { APPS, appsDir, measureApp } = await import('./measure.ts');
	const { loadRung } = await import('../src/harness/rung.ts');
	const { dragonDir } = await import('../src/style-export.ts');
	for (const name of [...pagesOf, ...wholeOf])
		if (!(APPS as ReadonlyArray<string>).includes(name))
			throw new Error(`${name} is not a yardstick app (${APPS.join(', ')})`);
	const pages: Record<string, PagesReport> = {};
	const whole: Record<string, WholeReport> = {};
	for (const app of pagesOf) {
		const started = performance.now();
		const screens = await measureApp(app, true);
		pages[app] = pagesReport(screens, Math.round((performance.now() - started) / 1000));
		console.error(`${app}: ${pages[app].count} of ${pages[app].of} pages compile (${pages[app].seconds} s)`);
	}
	for (const app of wholeOf) {
		const started = performance.now();
		let error: string | undefined;
		try {
			await loadRung(join(appsDir, app));
		} catch (thrown) {
			error = (thrown as Error).message;
		}
		const seconds = Math.round((performance.now() - started) / 1000);
		whole[app] = error === undefined ? { builds: true, seconds } : { builds: false, seconds, error };
		console.error(`${app}: the whole-app build ${error === undefined ? 'passes' : 'fails'} (${seconds} s)`);
	}
	return { markless: commitOf(appsDir), dragon: commitOf(dragonDir()), pages, whole };
}

if (import.meta.main) {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			pages: { type: 'string' },
			whole: { type: 'string' },
			out: { type: 'string' },
			record: { type: 'string' },
		},
	});
	const [command, ...files] = positionals;
	if (command === 'measure' && values.out !== undefined) {
		const report = await measure(appList(values.pages), appList(values.whole));
		writeFileSync(values.out, `${JSON.stringify(report, null, '\t')}\n`);
	} else if (command === 'check' && values.record !== undefined && files.length > 0) {
		const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
		const reports = files.map((file) => read(file) as GuardReport);
		const { failures, raises } = checkReports(read(values.record) as GuardRecord, reports);
		for (const report of reports) console.log(`Markless ${report.markless}, Dragon ${report.dragon}`);
		for (const report of reports) {
			for (const [app, pages] of Object.entries(report.pages))
				console.log(`${app}: ${pages.count} of ${pages.of} pages compile (${pages.seconds} s)`);
			for (const [app, whole] of Object.entries(report.whole))
				console.log(`${app}: whole-app build ${whole.builds ? 'passes' : 'fails'} (${whole.seconds} s)`);
		}
		for (const line of raises) console.log(`BETTER than the record, raise it: ${line}`);
		for (const line of failures) console.log(`FAILED ${line}`);
		if (values.out !== undefined)
			writeFileSync(values.out, `${JSON.stringify({ failures, raises }, null, '\t')}\n`);
		process.exitCode = failures.length > 0 ? 1 : 0;
	} else {
		console.error(
			'usage: guard.ts measure [--pages a,b] [--whole a,b] --out <report.json>\n       guard.ts check --record <record.json> [--out <result.json>] <report.json>...',
		);
		process.exitCode = 2;
	}
}
