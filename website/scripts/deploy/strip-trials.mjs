// Takes the owner's trial pages out of a deploy tree's website/: the `_` pages, their sound tables, and the designed sounds only they play.
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse, walk } from '@markless/yuku/yuku';

/** Every file or folder under pages/ whose name starts with `_`, at any depth. */
export function trialPagePaths(website) {
	const found = [];
	const walk = (dir) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const path = join(dir, entry.name);
			if (entry.name.startsWith('_')) found.push(path);
			else if (entry.isDirectory()) walk(path);
		}
	};
	walk(join(website, 'pages'));
	return found;
}

const isTrialPage = (page) => page.startsWith('/_') || page.includes('/_');

/** Drops the sound tables whose `page` is a trial page from sounds/index.ts, edited by its syntax tree, and deletes the files no other table imports. */
async function dropTrialTables(website) {
	const dir = join(website, 'components/docs/sounds');
	const indexFile = join(dir, 'index.ts');
	const source = readFileSync(indexFile, 'utf8');
	const { program } = parse(source, { path: indexFile });
	const cuts = [];
	const dropped = new Set();
	const files = [];
	let previousEnd = 0;
	for (const statement of program.body) {
		// A cut takes the space and comments before its statement along.
		const start = previousEnd;
		previousEnd = statement.end;
		if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') continue;
		const local = statement.specifiers.find((one) => one.type === 'ImportDefaultSpecifier')?.local.name;
		const specifier = statement.source.value;
		if (!local || !specifier.startsWith('./')) continue;
		const table = (await import(pathToFileURL(join(dir, specifier)).href)).default;
		if (typeof table?.page !== 'string' || !isTrialPage(table.page)) continue;
		dropped.add(local);
		files.push(join(dir, specifier));
		cuts.push([start, statement.end]);
	}
	const isDropped = (element) => element?.type === 'Identifier' && dropped.has(element.name);
	walk(program, {
		ArrayExpression(node, context) {
			if (!node.elements.some(isDropped)) return;
			const kept = node.elements.filter((element) => !isDropped(element));
			cuts.push([node.start, node.end, `[\n${kept.map((element) => `\t${source.slice(element.start, element.end)},\n`).join('')}]`]);
			context.skip();
		},
	});
	let next = source;
	for (const [start, end, text = ''] of cuts.sort((a, b) => b[0] - a[0])) next = next.slice(0, start) + text + next.slice(end);
	writeFileSync(indexFile, next);
	// A page's table may borrow entries from a trial table, so a trial file another table still imports stays.
	const imported = new Set();
	for (const name of readdirSync(dir).filter((name) => name.endsWith('.ts') && !files.includes(join(dir, name)))) {
		const other = parse(readFileSync(join(dir, name), 'utf8'), { path: name }).program;
		for (const statement of other.body)
			if (statement.type === 'ImportDeclaration') imported.add(join(dir, statement.source.value));
	}
	const removable = files.filter((path) => !imported.has(path));
	for (const path of removable) rmSync(path);
	return { cut: files.length, deleted: removable.length };
}

/** Keeps in fx-takes.json and public/sounds/fx only the takes a remaining page picked. */
async function pruneDesignedSounds(website) {
	const { SOUND_ENTRIES } = await import(pathToFileURL(join(website, 'components/docs/sounds/index.ts')).href + '?pruned');
	const picked = new Map();
	for (const entry of SOUND_ENTRIES) {
		if (!('fx' in entry) || entry.take === undefined || isTrialPage(entry.page)) continue;
		for (const take of [entry.take].flat()) picked.set(entry.fx, new Set([...(picked.get(entry.fx) ?? []), take]));
	}
	const takesFile = join(website, 'components/docs/soundboard/fx-takes.json');
	const designed = JSON.parse(readFileSync(takesFile, 'utf8'));
	designed.events = designed.events
		.map((event) => ({ ...event, takes: event.takes.filter((take) => picked.get(event.event)?.has(take.take)) }))
		.filter((event) => event.takes.length > 0);
	writeFileSync(takesFile, JSON.stringify(designed, null, '\t') + '\n');
	const keep = new Set(designed.events.flatMap((event) => event.takes.flatMap((take) => take.variations.map((each) => each.file))));
	const fxDir = join(website, 'public/sounds/fx');
	const missing = [...keep].filter((name) => !existsSync(join(fxDir, name)));
	if (missing.length) throw new Error(`picked sounds missing from public/sounds/fx: ${missing.join(', ')}`);
	let removed = 0;
	for (const name of readdirSync(fxDir))
		if (name.endsWith('.mp3') && !keep.has(name)) {
			rmSync(join(fxDir, name));
			removed++;
		}
	return { kept: keep.size, removed };
}

export async function stripTrials(website) {
	const pages = trialPagePaths(website);
	for (const path of pages) rmSync(path, { recursive: true, force: true });
	const tables = await dropTrialTables(website);
	const sounds = await pruneDesignedSounds(website);
	return { pages: pages.length, tables, sounds };
}
