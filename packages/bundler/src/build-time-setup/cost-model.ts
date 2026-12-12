/** A sync call's result up to this size travels inside its module; a bigger one would need a fetch a sync call cannot wait for. */
export const INLINE_SETUP_MAX_BYTES = 64 * 1024;

export type SetupCost = {
	/** The stored result, as the visitor would download it (gzip bytes). */
	readonly resultGzipBytes: number;
	/** App files the call reads, fetched or imported as data, that the visitor then no longer downloads (gzip bytes). */
	readonly inputGzipBytes: number;
};

export type SetupCostDecision = SetupCost & { readonly store: boolean };

/**
 * Whether shipping a call's result beats shipping the app files it reads. Bytes only: a measured time would let two
 * builds of one tree on machines of different speeds choose differently.
 */
export function storingSetupPays(cost: SetupCost): SetupCostDecision {
	return { ...cost, store: cost.resultGzipBytes < cost.inputGzipBytes };
}
