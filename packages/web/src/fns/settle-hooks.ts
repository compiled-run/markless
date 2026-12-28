import { asyncPlanes } from '../reconcile-plane-slot.ts';

export type SettleHook = NonNullable<typeof asyncPlanes.chain>;

const hooks = new Set<SettleHook>();
const runAll: SettleHook = (...wiring) => {
	for (const hook of hooks) hook(...wiring);
};

/** Runs `hook` for every @try as it is wired. Each page module installs what it needs, so one hook may be added again. */
export function addSettleHook(hook: SettleHook): void {
	hooks.add(hook);
	asyncPlanes.chain = runAll;
}
