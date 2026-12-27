import { afterAll, beforeAll, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { render, renderSSR } from '../../../src/index.ts';
import AttachBranch from './attach-branch.tsui';
import VisibleBranch from './visible-branch.tsui';

beforeAll(() => commands.serveLate('resume-branches.ts', 400));
afterAll(() => commands.serveLate('resume-branches.ts', 0));

// One test: the file is slow only for the first page that asks for it.
test('an @if follows a write made on arrival while the code for @if is still loading', async () => {
	const pages = await Promise.all([
		render(VisibleBranch),
		renderSSR(VisibleBranch),
		render(AttachBranch),
		renderSSR(AttachBranch),
	]);
	const shown = () =>
		pages.map(({ container }) => [
			container.querySelector('[data-woken]')?.textContent,
			container.querySelector('[data-croak]')?.textContent,
		]);
	await expect.poll(shown, { timeout: 5000 }).toEqual(pages.map(() => ['1', 'Ribbit!']));
});
