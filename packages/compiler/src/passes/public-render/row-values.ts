import type { PublicRenderModuleInput } from '../../artifacts.ts';
import { stateBranchChildren } from '../link/state-branches.ts';
import { rowItemProp } from './component-wiring.ts';
import { componentEdgesFor } from './shared.ts';

/** Whether a component hands a keyed row's own values to a child whose tree holds an @if or a list and keeps state. */
export function passesRowValues(input: PublicRenderModuleInput, componentName: string): boolean {
	return componentEdgesFor(input, componentName)
		.filter((edge) => edge.props.some(rowItemProp))
		.some(stateBranchChildren(input));
}

export function rowValueChildren(input: PublicRenderModuleInput, componentName: string): string {
	return passesRowValues(input, componentName)
		? 'marklessSsrFollowRowValues(marklessSsrChildren)'
		: 'marklessSsrChildren';
}
