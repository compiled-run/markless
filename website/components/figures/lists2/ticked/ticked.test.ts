import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeMove, describeTick, DONE, DONE_LINE, landing, move, RESET, TODOS } from './model.ts';
import { drawing } from './ticked.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_lists-key-3.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./ticked-anatomy.tsrx', import.meta.url), 'utf8');

describe('two phones showing one to-do list', () => {
	it('moves one job and shifts the jobs between', () => {
		expect(move(['a', 'b', 'c', 'd'], 1, 3)).toEqual(['a', 'c', 'd', 'b']);
		expect(move(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
		expect(landing(1, 130, 50, 4)).toBe(3);
		expect(landing(1, -400, 50, 4)).toBe(0);
		expect(landing(2, 20, 50, 4)).toBe(2);
	});

	it('starts with Feed the cat ticked on line 2', () => {
		expect(TODOS[DONE_LINE]?.id).toBe(DONE);
		expect(TODOS.map((todo) => todo.text)).toEqual(['Buy milk', 'Feed the cat', 'Do the taxes', 'Call Gran']);
	});

	it('says what one move left ticked in each phone', () => {
		expect(describeMove('cat', 3, [{ id: 'cat', line: 3 }], [{ id: 'taxes', line: 1 }])).toBe(
			'Feed the cat moves to line 4 in both phones. The first phone has Feed the cat on line 4 ticked. The second phone has Do the taxes on line 2 ticked.',
		);
		expect(describeMove('milk', 3, [], [{ id: 'cat', line: 1 }, { id: 'gran', line: 2 }])).toBe(
			'Buy milk moves to line 4 in both phones. The first phone has nothing ticked. The second phone has Feed the cat on line 2 and Call Gran on line 3 ticked.',
		);
		expect(describeTick('taxes', 2, true, false)).toBe('Ticked Do the taxes on line 3 of the second phone.');
		expect(RESET).toBe('Both lists are back as they started, with Feed the cat ticked on line 2.');
	});

	it('shows one list with two real @for blocks, and the tick is each row\'s own checkbox', () => {
		expect(piece).toContain('@for (const todo of todos; key todo.id) {');
		expect(piece).toContain('@for (const todo of todos; index i; key i) {');
		expect(piece.match(/@for \(/g)).toHaveLength(2);
		expect(piece.match(/<input type="checkbox"/g)).toHaveLength(2);
		expect(piece).toContain('todos = move(todos, from, to)');
	});

	it('labels each phone in plain words first and the code second', () => {
		expect(piece).toContain('<span>Rows told apart by the item</span>');
		expect(piece).toContain('<code>key todo.id</code>');
		expect(piece).toContain('<span>Rows told apart by their place</span>');
		expect(piece).toContain('<code>key i</code>');
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('draws the same phone every time and stays small', () => {
		expect(art.phone.ink.length).toBeGreaterThan(3000);
		expect(art.cat.ink.length).toBeGreaterThan(1500);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(60_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import TickedAnatomy from '../components/figures/lists2/ticked/ticked-anatomy.tsrx';");
		expect(page).toContain('<TickedAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by ticked.test.ts from ticked.ts. Run the figure tests with -u to refresh.
import type { drawing } from './ticked.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./ticked.art.ts');
	});
});
