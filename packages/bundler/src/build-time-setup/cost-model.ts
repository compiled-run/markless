/** A sync call's result up to this size travels inside its module; a bigger one would need a fetch a sync call cannot wait for. */
export const INLINE_SETUP_MAX_BYTES = 64 * 1024;

/** The least counted work a call stored for its work alone must do (spec 16, Cost). */
export const SETUP_WORK_MIN = 2_000_000;

/** The counted work each gzip byte of a result stored for its work alone must save (spec 16, Cost). */
export const SETUP_WORK_PER_GZIP_BYTE = 300;

/**
 * Nanoseconds per unit of counted work on the fastest machine measured (spec 16, Cost): pricing a visitor's work at
 * this speed means a slower device can only make fetching a stored result win by more.
 */
export const FASTEST_NS_PER_WORK_UNIT = 2.7;

/** Nanoseconds to unpack each byte of a stored file's value on the fastest machine measured: gunzip and undoing its transforms. */
export const FASTEST_NS_PER_UNPACKED_BYTE = 3;

export type SetupCost = {
	/** The stored result, as the visitor would download it: a file's packed bytes, an inline result's gzip bytes. */
	readonly resultGzipBytes: number;
	/** The stored value's own bytes, what the page unpacks a file into. */
	readonly resultBytes?: number;
	/** App files the call reads, fetched or imported as data, that the visitor then no longer downloads (gzip bytes). */
	readonly inputGzipBytes: number;
	/** Function bodies entered, loop iterations started and objects made in the call's code; absent when not counted. */
	readonly work?: number;
	/** The result travels as a file the page fetches only if it decides to, so the call can stay beside it. */
	readonly fetchable?: boolean;
};

export type SetupCostDecision = SetupCost & {
	readonly store: boolean;
	/**
	 * What pays for storing: fewer bytes than the files the call reads, work the page no longer does, or, for a page whose
	 * link is fast enough, work that takes longer than fetching the result's extra bytes.
	 */
	readonly pays?: 'bytes' | 'work' | 'link' | 'ready';
	/** For `link`: fetching wins on a link that delivers at least this many bytes per millisecond. */
	readonly fetchAboveBytesPerMs?: number;
	/** For `link`: how long the work takes on the fastest machine measured, the longest a page waits on a late fetch. */
	readonly computeMs?: number;
	/** For `link`: how long unpacking the fetched file takes on the fastest machine measured. */
	readonly decodeMs?: number;
	/** For `ready`: the bytes the call whose result it takes waits on, the head start its file has to arrive in. */
	readonly aheadBytes?: number;
	/** For `ready`: on a faster link than this the file, sharing the link, no longer arrives while that call waits. */
	readonly fetchBelowBytesPerMs?: number;
};

/**
 * A sync call's result over the inline limit, read only if its file has arrived by the call (spec 16, "Read when
 * ready"). The file shares the link with the earlier call's own bytes and delays them as long as it takes, so fetching
 * wins when its bytes and unpacking take less than the work (`file / rate + decode < compute`), and at a fair share it
 * arrives at `2 file / rate` while that call's wait ends at `(ahead + file) / rate`: unpacked within it when
 * `file / rate + decode <= ahead / rate`.
 */
export function storingReadyPays(cost: SetupCost & { readonly aheadBytes: number }): SetupCostDecision {
	if (cost.work === undefined || cost.work < SETUP_WORK_MIN) return { ...cost, store: false };
	const computeMs = (cost.work * FASTEST_NS_PER_WORK_UNIT) / 1e6;
	const decodeMs = Math.max(1, Math.ceil(((cost.resultBytes ?? 0) * FASTEST_NS_PER_UNPACKED_BYTE) / 1e6));
	const fetchAbove = Math.ceil(cost.resultGzipBytes / (computeMs - decodeMs));
	const fetchBelow = Math.floor((cost.aheadBytes - cost.resultGzipBytes) / decodeMs);
	const priced = { ...cost, computeMs: Math.ceil(computeMs), decodeMs, fetchBelowBytesPerMs: fetchBelow };
	if (decodeMs >= computeMs || fetchBelow <= fetchAbove) return { ...priced, store: false };
	return { ...priced, store: true, pays: 'ready', fetchAboveBytesPerMs: fetchAbove };
}

/**
 * Whether shipping a call's result beats shipping the app files it reads, or beats doing its work in the page.
 * Bytes and counts only: a measured time would let two builds of one tree on machines of different speeds choose
 * differently.
 */
export function storingSetupPays(cost: SetupCost): SetupCostDecision {
	if (cost.resultGzipBytes < cost.inputGzipBytes) return { ...cost, store: true, pays: 'bytes' };
	if (cost.work !== undefined && cost.work >= workNeeded(cost.resultGzipBytes))
		return { ...cost, store: true, pays: 'work' };
	if (cost.fetchable && cost.work !== undefined && cost.work >= SETUP_WORK_MIN) {
		const computeMs = (cost.work * FASTEST_NS_PER_WORK_UNIT) / 1e6;
		const decodeMs = ((cost.resultBytes ?? 0) * FASTEST_NS_PER_UNPACKED_BYTE) / 1e6;
		if (decodeMs >= computeMs) return { ...cost, store: false };
		return {
			...cost,
			store: true,
			pays: 'link',
			fetchAboveBytesPerMs: Math.ceil((cost.resultGzipBytes - cost.inputGzipBytes) / (computeMs - decodeMs)),
			computeMs: Math.ceil(computeMs),
			decodeMs: Math.ceil(decodeMs),
		};
	}
	return { ...cost, store: false };
}

/** The counted work a result of this gzip size must save to be stored for its work alone. */
export function workNeeded(resultGzipBytes: number): number {
	return Math.max(SETUP_WORK_MIN, SETUP_WORK_PER_GZIP_BYTE * resultGzipBytes);
}
