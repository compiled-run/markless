// The arm opens and its attach runs however late the row component's code arrives, as on a cold runner.
import { afterEach, expect, test } from 'vitest';
import { cleanup, render } from '../../../../src/index.ts';
import LateRowsPage from './late-rows-page.tsui';
import { until } from './until.ts';

afterEach(cleanup);

const one = (selector: string) => {
	const found = document.querySelector<HTMLElement>(selector);
	if (!found) throw new Error(`Expected ${selector} on the page.`);
	return found;
};

test("client-rendered: the row component's code arriving late still opens the arm and runs its attach", async () => {
	await render(LateRowsPage);
	await until(() => document.querySelector('[data-link="b"]') !== null, true);
	one('[data-return="b"]').click();
	await until(() => one('[data-link="b"]').dataset.attached, 'yes');
	expect(document.activeElement).toBe(one('[data-link="b"]'));
});

test('client-rendered: a click while another trigger is still starting the runtime waits for that start, so its write still opens the arm', async () => {
	const { runtime } = await render(LateRowsPage);
	const started = runtime.runtime.start();
	// The graph exists before start finishes, and the late row code keeps start running past the click.
	const graphBuilt = () => {
		try {
			return Boolean(runtime.graph);
		} catch {
			return false;
		}
	};
	await expect.poll(graphBuilt).toBe(true);
	one('[data-return="b"]').click();
	await until(() => one('[data-link="b"]').dataset.attached, 'yes');
	await started;
});
