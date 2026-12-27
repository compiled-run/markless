import type { PrerenderDataSurface } from '../prerender/evaluator.ts';

/** The render data an `@if` draws from when what stands around it in its component stays on the page as it is. */
export function marklessArmAlone(
	page: PrerenderDataSurface,
	outside: Readonly<Record<string, ReadonlyArray<number>>>,
): PrerenderDataSurface {
	return {
		...page,
		keepsShown: true,
		renderData: {
			...page.renderData,
			chunks: page.renderData.chunks.map((chunk) => ({
				...chunk,
				slots: chunk.slots.filter((_, at) => !outside[chunk.id]?.includes(at)),
			})),
		},
	};
}
