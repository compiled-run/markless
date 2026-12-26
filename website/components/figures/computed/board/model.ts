// The departures figure's values: two trains, how late each is, the due time worked out for each, and what the live region says.
export const TRAINS = {
	york: { name: 'YORK', at: 10 * 60 + 15 },
	hull: { name: 'HULL', at: 10 * 60 + 40 },
} as const;
export type Train = keyof typeof TRAINS;
export const STEP = 5;
export const MOST_LATE = 60;

/** Minutes past midnight as the four digits a flap board shows: 10:20 is "1020". */
export const digits = (minutes: number) => {
	const m = ((minutes % 1440) + 1440) % 1440;
	return String(Math.floor(m / 60)).padStart(2, '0') + String(m % 60).padStart(2, '0');
};

/** The computed value: a train's due time, from its timetable and how late it is. */
export const dueOf = (train: Train, late: number) => digits(TRAINS[train].at + late);
export const later = (late: number) => (late + STEP > MOST_LATE ? 0 : late + STEP);
export const flip = (beat: string) => (beat === 'odd' ? 'even' : 'odd');
const spoken = (four: string) => `${four.slice(0, 2)}:${four.slice(2)}`;
const title = (train: Train) => TRAINS[train].name.charAt(0) + TRAINS[train].name.slice(1).toLowerCase();

export function describeDelay(train: Train, late: number): string {
	const other: Train = train === 'york' ? 'hull' : 'york';
	const how = late === 0 ? 'back on time' : `${late} minutes late`;
	return `${title(train)} is ${how}, so only its due time was calculated again: ${spoken(dueOf(train, late))}. ${title(other)} did not change.`;
}
