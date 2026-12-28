// The slow-motion clock: the first half-second after a reload, when the usual page snaps from day to night, and what each moment says.
import { flashes } from '../storage-flash-kit/model.ts';

export const END = 500;
export const STEP = 10;
/** The usual way reads the saved choice here and snaps to it. */
export const SNAP = 300;

export const clampTime = (ms: number) => Math.min(END, Math.max(0, Math.round(ms / STEP) * STEP));
export const phaseAt = (ms: number) => (ms < SNAP ? 'early' : 'late');

export function sayAt(ms: number, mode: string) {
	if (!flashes(mode)) return 'Nothing to flash: the saved choice is the starting one.';
	if (ms < SNAP) return `${ms} ms after the reload: the storage() page is night, the other page is still day.`;
	return `${ms} ms after the reload: both pages are night. The other page snapped from day at ${SNAP} ms.`;
}

export const saySaved = (mode: string) => (flashes(mode) ? `Saved ${mode}. Move the time to see how each page starts.` : 'Saved day, the starting value. Nothing will flash.');
