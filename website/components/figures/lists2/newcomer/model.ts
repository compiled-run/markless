// The four men in the line, the one who comes in through the door, and the sentence the live region speaks after each change.
import { toldApartBy, whoIs } from '../lineup/model.ts';

export type Key = 'id' | 'i';

/** Who stands where at the start, left to right from the door. */
export const START_IDS = ['hat', 'moustache', 'stripes', 'curls'] as const;

/** The man brought in at the front of the line. */
export const NEWCOMER = 'bowler';

/** A man standing forward, and the painted number he stands under (1 to 5). */
export type Mark = { id: string; spot: number };

/** The line with the newcomer added at the front, or sent back out if he is already in it. */
export function door<T extends { id: string }>(line: readonly T[], newcomer: T): T[] {
	if (line.some((one) => one.id === newcomer.id)) return line.filter((one) => one.id !== newcomer.id);
	return [newcomer, ...line];
}

export function describeStep(spot: number, id: string | undefined, forward: boolean): string {
	if (!id) return `Nobody is standing at number ${spot} yet.`;
	if (forward) return `Number ${spot}, step forward: ${whoIs(id)} steps out of the line.`;
	return `${capital(whoIs(id))} steps back into the line at number ${spot}.`;
}

/** What the door did, and whether standing forward stayed with the man or with the spot. */
export function describeDoor(came: boolean, key: Key, before: readonly Mark[], after: readonly Mark[], line: readonly string[]): string {
	const moved = came
		? `One more suspect, ${whoIs(NEWCOMER)}, comes in at the front, and everyone moves one spot along.`
		: `${capital(whoIs(NEWCOMER))} goes back out of the door, and everyone moves one spot back.`;
	const was = before.map((mark) => mark.id);
	const now = after.map((mark) => mark.id);
	const relieved = relievedOf(before, after, line);
	if (now.length === 0) return was.length === 0 ? moved : `${moved} Nobody is standing forward now.`;
	const spots = numbers(after);
	if (relieved.length === 0 && now.every((id) => was.includes(id))) return `${moved} ${capital(names(now))} ${is(now)} still standing forward, now under ${spots}.`;
	const rest = relieved.length ? `, and ${names(relieved)} ${is(relieved)} back in the line` : '';
	const what = key === 'i' ? `The spot under ${spots} stayed forward, so now` : 'Now';
	return `${moved} ${what} ${names(now)} ${is(now)} standing forward${rest}.`;
}

export function describeKey(key: Key): string {
	return `${toldApartBy(key)} Everyone steps back into line.`;
}

/** The ids that were forward before a change and are back in the line after it. */
export function relievedOf(before: readonly Mark[], after: readonly Mark[], line: readonly string[]): string[] {
	const now = after.map((mark) => mark.id);
	return before.map((mark) => mark.id).filter((id) => !now.includes(id) && line.includes(id));
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const names = (ids: readonly string[]) => ids.map(whoIs).join(' and ');
const is = (ids: readonly string[]) => (ids.length === 1 ? 'is' : 'are');
const numbers = (marks: readonly Mark[]) => (marks.length === 1 ? 'number ' : 'numbers ') + marks.map((mark) => mark.spot).join(' and ');
