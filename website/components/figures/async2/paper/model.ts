// The paper's headlines, the order a refresh brings them in, and the sentence the live region speaks after each change.
export const MASTHEAD = 'The Daily Yawn';

export const STORIES = [
	{ top: 'Man finds', bottom: 'other sock', photo: 'socks' },
	{ top: 'Toast lands', bottom: 'butter up', photo: 'toast' },
	{ top: 'Pigeon made', bottom: 'mayor', photo: 'pigeon' },
	{ top: 'Kettle boils', bottom: 'unwatched', photo: 'kettle' },
] as const;

export type Step = 'printed' | 'waiting' | 'fresh';

/** How long the phone takes to write a headline, in milliseconds. */
export const WAIT = 1500;

/** How far, in drawing units, the screen must be pulled before letting go refreshes it. */
export const PULL = 7;

/** The most the screen moves down while it is pulled or waiting. */
export const STRETCH = 12;

export const next = (story: number) => (story + 1) % STORIES.length;

export const headline = (story: number) => {
	const one = STORIES[story] ?? STORIES[0];
	return `${one.top} ${one.bottom}`;
};

/** A drag of `dy` drawing units, halved and capped so the screen gives less than the finger moves. */
export const stretch = (dy: number) => Math.round(Math.max(0, Math.min(STRETCH, dy * 0.5)));

export function describeWait(story: number): string {
	return `You pulled down. The reporter's notepad is on the phone now, and the phone is writing the next headline. ${headline(story)} stays until it is done.`;
}

export function describeFresh(story: number): string {
	return `After a short wait the phone shows ${headline(story)}. It was written on the phone, from the same notepad.`;
}

export const RESET = `Back to the morning: the headline ${headline(0)} came with the paper, written at the press before it was sent.`;
