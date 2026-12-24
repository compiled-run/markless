import { armCode } from '../arm-code-slot.ts';

export const loaders = {
	branches: () => import('../resume-branches.ts'),
	commit: () => import('../resume-commit-arm.ts'),
	boundaries: () => import('../resume-async-wiring.ts'),
	lists: () => import('../resume-repeat-branch-arm.ts'),
};

/** Called by the bundler's modules that have an `@if`, `@switch` or `@try`, or render a component that does. */
export function installMarklessArmCode(): void {
	Object.assign(armCode, loaders);
}
