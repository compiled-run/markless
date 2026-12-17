import { afterEach, expect, test } from 'vitest';
import { changesAt, heard, openChanges, recordWrite, reportTouched, type CheckedAnswer } from '../src/changes.ts';

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
});

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

const answer = (value: unknown): CheckedAnswer[] => [
	{ graphNodeId: 'computed:shown', snapshot: { status: 'fulfilled', key: null, value } as never },
];

let loads = 0;

/**
 * A page whose check reads `reads` (as a wrapped data module reports them) and answers `value`; `complete` is the
 * build's fact that every data module the page's loads reach reports.
 */
function connect(reads: readonly string[] | 'unknown', value: { current: unknown }, complete = true) {
	const controller = new AbortController();
	opened.push(controller);
	let checks = 0;
	void openChanges({
		load: `narrowing-${loads++}`,
		viewer: `viewer-${loads}`,
		at: null,
		signal: controller.signal,
		described: complete,
		check: async () => {
			checks++;
			reportTouched(reads);
			await tick();
			return answer(value.current);
		},
	}).body!.getReader().read();
	return { checks: () => checks };
}

/** A write whose handler touched `names`; `complete` is the build's fact that every data module it reaches reports. */
async function write(names: readonly string[] | 'unknown', complete = true) {
	const { touched } = await recordWrite(async () => reportTouched(names), complete);
	heard({ touched });
	await tick(300);
}

test('a write whose touched names cannot meet what a load last read does not check that load', async () => {
	const boards = connect(['state:server/boards.ts'], { current: 1 });
	await tick(300);
	expect(boards.checks()).toBe(1);

	await write(['state:server/profile.ts']);
	expect(boards.checks()).toBe(1);

	await write(['state:server/boards.ts']);
	expect(boards.checks()).toBe(2);
});

test('a write the build has not fully described checks every load', async () => {
	const boards = connect(['state:server/boards.ts'], { current: 1 });
	await tick(300);
	await write(['state:server/profile.ts'], false);
	expect(boards.checks()).toBe(2);
	await write('unknown');
	expect(boards.checks()).toBe(3);
});

test('a page the build has not fully described is checked at every write', async () => {
	const boards = connect(['state:server/boards.ts'], { current: 1 }, false);
	await tick(300);
	await write(['state:server/profile.ts']);
	expect(boards.checks()).toBe(2);
});

test('a load whose last check read something unnamed is checked at every write', async () => {
	const elsewhere = connect('unknown', { current: 1 });
	await tick(300);
	await write(['state:server/profile.ts']);
	expect(elsewhere.checks()).toBe(2);
});

test('a write counts as a change even when it checks no load', async () => {
	connect(['state:server/boards.ts'], { current: 1 });
	await tick(300);
	const before = changesAt();
	await write(['state:server/profile.ts']);
	expect(changesAt()).not.toBe(before);
});
