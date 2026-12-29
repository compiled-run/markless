import { expect, test, vi } from 'vitest';
import { isPageOwnRuntime } from '../src/build/page-own-runtime.ts';

vi.mock('@markless/web/packed-modules', () => ({
	PACKED_MODULES: {
		'fns/field-at-event.js': ['fns/field-at-event'],
		'field-at-event-CZz5-W4C.js': ['fns/field-at-event'],
		'fns/arm-gate.js': ['fns/arm-gate'],
	},
}));

test('form field code belongs to its page in the repository and in an installed app', () => {
	const dist = '/app/node_modules/@markless/web/dist';
	expect(isPageOwnRuntime('/repo/packages/web/src/fns/field-at-event.ts')).toBe(true);
	expect(isPageOwnRuntime(`${dist}/fns/field-at-event.js`)).toBe(true);
	// The published entry only passes the names on; its code sits in this file.
	expect(isPageOwnRuntime(`${dist}/field-at-event-CZz5-W4C.js`)).toBe(true);
	expect(isPageOwnRuntime(`${dist}/fns/arm-gate.js`)).toBe(false);
});

test('storage() code belongs to the pages that use it', () => {
	expect(isPageOwnRuntime('/repo/packages/web/src/fns/storage-plane.ts')).toBe(true);
	expect(isPageOwnRuntime('/repo/packages/web/src/fns/storage-cookie-limit.ts')).toBe(true);
});
