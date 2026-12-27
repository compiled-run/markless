import type { PublicRenderModuleInput } from '../../artifacts.ts';
import { markGenerated, placeAuthored } from '../../authored-positions.ts';

type PlacedInput = Pick<PublicRenderModuleInput, 'source' | 'semanticGraph'>;

/** Puts where authored text was written around it: at `start` when it is what stands there. */
export function authoredPlace(input: PlacedInput, start?: number): { readonly place?: (text: string) => string } {
	const { authoredTexts } = input.semanticGraph;
	return authoredTexts
		? { place: (text) => placeAuthored(authoredTexts, text, start, input.source.source) }
		: {};
}

/** The code a component compiles to: what no authored text accounts for stands for the component. */
export function componentPlace(input: PlacedInput, component: { readonly start: number }, code: string): string {
	return input.semanticGraph.authoredTexts ? markGenerated(code, component.start) : code;
}

/** The function a computed runs or the value a state starts from, by what they belong to. */
export function definitionPlace(input: PlacedInput, graphNodeId: string): ReturnType<typeof authoredPlace> {
	return input.semanticGraph.authoredTexts
		? authoredPlace(
				input,
				input.semanticGraph.graphBindings.find((binding) => binding.id === graphNodeId)?.writtenAt,
			)
		: {};
}
