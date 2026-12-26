// Two campsites whose radios are both labelled base; the class each file adds is the channel it listens on.
export const CAMPS = [
	{ id: 'lake', file: 'lake.tsui', scope: 'mk-1aofz8i' },
	{ id: 'hill', file: 'hill.tsui', scope: 'mk-1c99aem' },
] as const;

export type Channel = (typeof CAMPS)[number]['id'];

/** Nobody is holding the talk button. */
export const QUIET = '';
export type Air = Channel | typeof QUIET;

export function campOf(channel: Channel) {
	return CAMPS.find((camp) => camp.id === channel) ?? CAMPS[0];
}

export function turn(channel: Channel): Channel {
	return channel === 'lake' ? 'hill' : 'lake';
}

/** The channels heard so far, with this one added once. */
export function hear(heard: readonly Channel[], channel: Channel): Channel[] {
	return heard.includes(channel) ? heard.slice() : [...heard, channel];
}

export function describeCall(channel: Channel): string {
	const camp = campOf(channel);
	const other = campOf(turn(channel));
	return `Base, come in. Only the base radio at the ${camp.id}, on channel ${camp.scope}, lights up. The one at the ${other.id} stays dark.`;
}

export function describeTurn(channel: Channel): string {
	return `The hiker's radio is now on the ${channel} channel.`;
}
