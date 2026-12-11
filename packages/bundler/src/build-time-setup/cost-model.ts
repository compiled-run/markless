import { PACK_COST_MODEL } from '../build/pack-cost-model.ts';

/** The visitor a stored setup result must pay off for: a 5 Mbit/s connection and a CPU 4 times slower than the build's. */
export const SETUP_REFERENCE_VISITOR = { megabitsPerSecond: 5, cpuSlowdown: 4 } as const;

/**
 * Storing must save the reference visitor at least this long. Below it the choice would rest on timing noise, and two
 * builds of one tree could choose differently.
 */
export const SETUP_MIN_SAVING_MS = 50;

/** A sync call's result up to this size travels inside its module; a bigger one would need a fetch a sync call cannot wait for. */
export const INLINE_SETUP_MAX_BYTES = 64 * 1024;

export type SetupCost = {
	/** The stored result, as the visitor would download it (gzip bytes). */
	readonly resultGzipBytes: number;
	/** Files the call reads that the visitor then no longer downloads (gzip bytes), and how many. */
	readonly inputGzipBytes: number;
	readonly inputFiles: number;
	/** Build-machine milliseconds to run the call, and to decode its stored result. */
	readonly computeMs: number;
	readonly decodeMs: number;
	/** `file`: fetched when the call would run; `inline`: part of the module that makes the call. */
	readonly carried: 'file' | 'inline';
};

export type SetupCostDecision = {
	readonly store: boolean;
	/** Milliseconds for the reference visitor, each way. */
	readonly storedMs: number;
	readonly computedMs: number;
	/** The speed above which storing wins, in Mbit/s: 0 when it wins at every speed, null when it never does. */
	readonly breakEvenMbps: number | null;
};

const transferMs = (gzipBytes: number) =>
	(gzipBytes * 8) / (SETUP_REFERENCE_VISITOR.megabitsPerSecond * 1000);
const visitorCpuMs = (buildMs: number) => buildMs * SETUP_REFERENCE_VISITOR.cpuSlowdown;

/** Whether shipping a call's result beats the reference visitor downloading the call's inputs and running it. */
export function storingSetupPays(cost: SetupCost): SetupCostDecision {
	const storedRound = cost.carried === 'file' ? PACK_COST_MODEL.roundMs : 0;
	const computedRound = cost.inputFiles > 0 ? PACK_COST_MODEL.roundMs : 0;
	const storedMs = storedRound + transferMs(cost.resultGzipBytes) + visitorCpuMs(cost.decodeMs);
	const computedMs =
		computedRound + transferMs(cost.inputGzipBytes) + visitorCpuMs(cost.computeMs);
	return {
		store: computedMs - storedMs >= SETUP_MIN_SAVING_MS,
		storedMs: Math.round(storedMs),
		computedMs: Math.round(computedMs),
		breakEvenMbps: breakEven(cost),
	};
}

function breakEven(cost: SetupCost): number | null {
	const extraBits = (cost.resultGzipBytes - cost.inputGzipBytes) * 8;
	const savedSeconds = visitorCpuMs(cost.computeMs - cost.decodeMs) / 1000;
	if (extraBits <= 0) return savedSeconds >= 0 ? 0 : null;
	if (savedSeconds <= 0) return null;
	return Math.round((extraBits / 1e6 / savedSeconds) * 10) / 10;
}
