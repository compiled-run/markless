// The order the men come back in through the door, and the sentence the live region speaks after each change.
import { SUSPECTS, toldApartBy, whoIs } from '../lineup/model.ts';

export type Key = 'id' | 'i';
export type Door = 'shut' | 'out' | 'in';

/** Where each spot's man comes from when the line files back in: nobody keeps his spot, and five trips go through every order of the cycle. */
const ORDER = [2, 4, 1, 0, 3] as const;

export function fileIn<T>(line: readonly T[]): T[] {
	return ORDER.map((from) => line[from]).filter((man): man is T => man !== undefined);
}

/** The label each man's own checkbox reads: whether he has the disguise on. */
export const WEARS = Object.fromEntries(SUSPECTS.map(({ id, who }) => [id, 'Disguise on ' + who])) as Record<(typeof SUSPECTS)[number]['id'], string>;

export function describeWear(id: string, on: boolean): string {
	if (on) return `The disguise goes on ${whoIs(id)}.`;
	return `The disguise comes off ${whoIs(id)} and goes back in the tray.`;
}

/** After the men come back in: `wearer` had it on, and now `now` in `spot` has it on. */
export function describeReturn(wearer: string, now: string, spot: number): string {
	const back = 'The men file back in through the door in a new order.';
	if (!wearer || !now) return back;
	if (wearer === now) return `${back} The disguise is still on ${whoIs(now)}, now in spot ${spot + 1}.`;
	return `${back} The disguise stayed in spot ${spot + 1}, so ${whoIs(now)} has it on, and ${whoIs(wearer)} is bare-faced.`;
}

export function describeKey(key: Key): string {
	return `${toldApartBy(key)} The disguise goes back in the tray.`;
}
