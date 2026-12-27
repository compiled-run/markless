import { expect, test } from 'vitest';
import { addSettleHook, type SettleHook } from '../src/fns/settle-hooks.ts';
import { asyncPlanes } from '../src/reconcile-plane-slot.ts';

test('every installed hook runs once per @try, however often and in whatever order pages install them', () => {
	const ran: string[] = [];
	const first: SettleHook = () => void ran.push('first');
	const second: SettleHook = () => void ran.push('second');
	for (const hook of [first, second, first, second, first]) addSettleHook(hook);
	const [input, boundary] = [{}, {}] as Parameters<SettleHook>;
	asyncPlanes.chain?.(input, boundary, []);
	expect(ran).toEqual(['first', 'second']);
});
