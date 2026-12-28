import { describe, expect, it } from 'vitest';
import { pressTool } from './press.ts';

function block() {
	const box = { className: 'code-block' } as unknown as HTMLElement;
	const button = (action: string) => ({
		dataset: { codeAction: action },
		closest: (selector: string) => (selector === '.code-block' ? box : null),
	});
	const icon = (action: string) => ({
		closest: (selector: string) => (selector === '[data-code-action]' ? button(action) : null),
	});
	const pressed: string[] = [];
	const session = { press: (action: string) => pressed.push(action) };
	let ready: () => void = () => {};
	const started = new Promise<typeof session>((resolve) => (ready = () => resolve(session)));
	const starts: HTMLElement[] = [];
	const start = (from: HTMLElement) => {
		starts.push(from);
		return started;
	};
	return { box, icon, pressed, starts, start, ready: () => ready() };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('a press on a header button', () => {
	it('runs once the session it started is ready, when it landed before the session loaded', async () => {
		const page = block();
		pressTool(page.icon('lines'), page.start);
		await settle();
		expect(page.starts).toEqual([page.box]);
		expect(page.pressed).toEqual([]);
		page.ready();
		await settle();
		expect(page.pressed).toEqual(['lines']);
	});

	it('runs each press once, in order, before and after the session is ready', async () => {
		const page = block();
		pressTool(page.icon('fullscreen'), page.start);
		pressTool(page.icon('reset'), page.start);
		page.ready();
		await settle();
		pressTool(page.icon('fullscreen'), page.start);
		await settle();
		expect(page.pressed).toEqual(['fullscreen', 'reset', 'fullscreen']);
	});

	it('starts nothing for a press outside the header buttons', async () => {
		const page = block();
		pressTool({ closest: () => null }, page.start);
		pressTool(null, page.start);
		page.ready();
		await settle();
		expect(page.starts).toEqual([]);
		expect(page.pressed).toEqual([]);
	});
});
