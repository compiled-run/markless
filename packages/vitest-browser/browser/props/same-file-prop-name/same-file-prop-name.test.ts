import { afterEach, expect } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { reset } from '../../rows/reads/matched-values/gates.ts';
import { click, each, poll, text } from '../../async/uc-witnesses/support.ts';
import { Shadow } from './shadow.tsui';

// A same-file component's prop named like the parent's state is another binding: the parent's values read their own state.
afterEach(() => {
	reset();
	cleanup();
});

each('a value reads its own state when a same-file component has a prop of that name', { csr: () => render(Shadow), ssr: () => renderSSR(Shadow) }, async (container) => {
	await expect.poll(() => text(container, '[data-content]'), poll).toBe('files of A');
	expect(text(container, '[data-label]')).toBe('label A');
	click(container, '[data-pick-b]');
	await expect.poll(() => text(container, '[data-content]'), poll).toBe('files of B');
	expect(text(container, '[data-label]')).toBe('label B');
	expect(text(container, '[data-badge]')).toBe('B');
});
