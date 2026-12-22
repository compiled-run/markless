import type { PublicRenderModuleInput } from '../../artifacts.ts';
import { stateBranchChildren } from '../link/state-branches.ts';
import { componentEdgesFor } from './shared.ts';

/** Whether a component hands a keyed row's own values to a child whose tree holds an @if they do not decide. */
export function passesRowValues(input: PublicRenderModuleInput, componentName: string): boolean {
	return componentEdgesFor(input, componentName)
		.filter((edge) =>
			edge.props.some((prop) => prop.kind === 'opaque' && prop.rowRead && !prop.fixedValue),
		)
		.some(stateBranchChildren(input));
}

export function rowValuesComposition(
	input: PublicRenderModuleInput,
	componentName: string,
	composition: string,
): string {
	return passesRowValues(input, componentName)
		? `marklessSsrFollowRowValues(${composition}, marklessSsrChildren)`
		: composition;
}
