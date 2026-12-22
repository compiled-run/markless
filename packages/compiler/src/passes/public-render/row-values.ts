import type { PublicRenderModuleInput } from '../../artifacts.ts';
import { componentEdgesFor } from './shared.ts';

/** Whether a component hands a keyed row's own values to a child it renders. */
export function passesRowValues(input: PublicRenderModuleInput, componentName: string): boolean {
	return componentEdgesFor(input, componentName).some((edge) =>
		edge.props.some((prop) => prop.kind === 'opaque' && prop.rowRead && !prop.fixedValue),
	);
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
