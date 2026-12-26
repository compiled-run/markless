/** A sync call's result up to this size travels inside its module; a bigger one would need a fetch a sync call cannot wait for. */
export const INLINE_SETUP_MAX_BYTES = 64 * 1024;

/** The least counted work a call stored for its work alone must do (spec 16, Cost). */
export const SETUP_WORK_MIN = 2_000_000;

/** The counted work each gzip byte of a result stored for its work alone must save (spec 16, Cost). */
export const SETUP_WORK_PER_GZIP_BYTE = 300;

export type SetupCost = {
	/** The stored result, as the visitor would download it (gzip bytes). */
	readonly resultGzipBytes: number;
	/** App files the call reads, fetched or imported as data, that the visitor then no longer downloads (gzip bytes). */
	readonly inputGzipBytes: number;
	/** Function bodies entered, loop iterations started and objects made in the call's code; absent when not counted. */
	readonly work?: number;
};

export type SetupCostDecision = SetupCost & {
	readonly store: boolean;
	/** What pays for storing: fewer bytes than the files the call reads, or work the page no longer does. */
	readonly pays?: 'bytes' | 'work';
};

/**
 * Whether shipping a call's result beats shipping the app files it reads, or beats doing its work in the page.
 * Bytes and counts only: a measured time would let two builds of one tree on machines of different speeds choose
 * differently.
 */
export function storingSetupPays(cost: SetupCost): SetupCostDecision {
	if (cost.resultGzipBytes < cost.inputGzipBytes) return { ...cost, store: true, pays: 'bytes' };
	if (cost.work !== undefined && cost.work >= workNeeded(cost.resultGzipBytes))
		return { ...cost, store: true, pays: 'work' };
	return { ...cost, store: false };
}

/** The counted work a result of this gzip size must save to be stored for its work alone. */
export function workNeeded(resultGzipBytes: number): number {
	return Math.max(SETUP_WORK_MIN, SETUP_WORK_PER_GZIP_BYTE * resultGzipBytes);
}
