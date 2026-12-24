import { startBuildPool } from '../../packages/router/test/support/fixture-build-pool.ts';
import { startBuilder } from '../../packages/router/test/support/fixture-builder.ts';

// MARKLESS_FRESH_FIXTURE_BUILDS=1 gives every fixture build a process of its own, to tell whether a failure comes from sharing one.
export default function setup(): Promise<() => Promise<void>> | undefined {
	if (process.env.MARKLESS_FRESH_FIXTURE_BUILDS) return undefined;
	return startBuildPool(startBuilder, { idleMs: 30_000, keepBelowMb: 2_000 });
}
