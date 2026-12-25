// The order the men stand in after each blackout, and the sentence the live region speaks after each change.
import { toldApartBy, whoIs } from '../lineup/model.ts';

export type Key = 'id' | 'i';
export type Lights = 'on' | 'off' | 'back';

/** Where each spot's man comes from after the lights go out: nobody keeps his spot. */
const SHUFFLE = [3, 4, 0, 1, 2] as const;

export function shuffle<T>(line: readonly T[]): T[] {
	return SHUFFLE.map((from) => line[from]).filter((man): man is T => man !== undefined);
}

export function describePick(id: string): string {
	return `The witness points at ${whoIs(id)}.`;
}

/** After the lights come back: the finger is on `spot`, `now` stands there, and `picked` is the man the witness chose. */
export function describeShuffle(picked: string, now: string, spot: number): string {
	const moved = 'The lights come back on and the men have swapped places.';
	if (!picked || !now) return moved;
	if (picked === now) return `${moved} The witness still points at ${whoIs(now)}, now in spot ${spot + 1}.`;
	return `${moved} The finger stayed on spot ${spot + 1}, so it points at ${whoIs(now)} instead of ${whoIs(picked)}.`;
}

export function describeKey(key: Key): string {
	return `${toldApartBy(key)} Nobody is picked now.`;
}
