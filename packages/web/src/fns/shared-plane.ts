import { createSharedGraphPlane } from '@markless/runtime/graph-shared';
import type { SharedPlaneHost } from '../payload-graph-construct.ts';

export function installMarklessSharedPlane(): void {
	(globalThis as SharedPlaneHost).__marklessSharedPlane = createSharedGraphPlane;
}
