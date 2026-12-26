// The chat app the figure shows on three targets: its guild, channels and people, and what each target adds of its own.
export const TARGETS = ['web', 'ios', 'android'] as const;
export type Target = (typeof TARGETS)[number];
export const NAMES: Record<Target, string> = { web: 'Web', ios: 'iOS', android: 'Android' };

export const GUILD = 'Moss Keep';
export const ADDRESS = 'mosskeep.chat';

export type Person = 'juno' | 'rafa' | 'mei' | 'tobi' | 'you';
export const PEOPLE: Record<Person, { readonly name: string; readonly tint: string }> = {
	juno: { name: 'Juno', tint: 'var(--yellow)' },
	rafa: { name: 'Rafa', tint: 'var(--green-soft)' },
	mei: { name: 'Mei', tint: 'var(--pink)' },
	tobi: { name: 'Tobi', tint: 'var(--purple)' },
	you: { name: 'You', tint: 'color-mix(in oklch, var(--pink) 50%, var(--yellow))' },
};

export interface Message {
	readonly id: string;
	readonly from: Person;
	readonly text: string;
	readonly photo?: boolean;
}

export interface Channel {
	readonly id: string;
	readonly unread: number;
	readonly messages: readonly Message[];
}

export const CHANNELS: readonly Channel[] = [
	{
		id: 'general',
		unread: 0,
		messages: [
			{ id: 'g1', from: 'juno', text: 'Who took my seat by the fire?' },
			{ id: 'g2', from: 'tobi', text: 'The cat. He has a lawyer now.' },
			{ id: 'g3', from: 'rafa', text: 'Let him have it. He tanked for us.' },
			{ id: 'g4', from: 'juno', text: 'Then he owes me a cushion.' },
		],
	},
	{
		id: 'raid-night',
		unread: 2,
		messages: [
			{ id: 'r1', from: 'rafa', text: 'Raid at nine. Bring potions.' },
			{ id: 'r2', from: 'mei', text: 'Bringing snacks. Same thing.' },
			{ id: 'r3', from: 'tobi', text: 'Who pulled the boss early last time?' },
			{ id: 'r4', from: 'juno', text: 'Not me. I was making tea.' },
			{ id: 'r5', from: 'mei', text: 'It was the cat. He walked on the keyboard.' },
		],
	},
	{
		id: 'pet-pics',
		unread: 0,
		messages: [
			{ id: 'p1', from: 'mei', text: 'He fits. He believes it.', photo: true },
			{ id: 'p2', from: 'juno', text: 'Absolute unit.' },
			{ id: 'p3', from: 'rafa', text: 'Is that the one who pulled the boss?' },
		],
	},
];

const REPLIES: Record<string, readonly string[]> = {
	general: ['Cushion is on its way.', 'The cat says no.'],
	'raid-night': ['Count me in!', 'Bringing extra potions.'],
	'pet-pics': ['He fits perfectly.', 'Ten out of ten.'],
};

/** The reply waiting in a channel's message box, or '' once both are sent. */
export function nextReply(channel: string, sent: readonly Sent[]): string {
	const count = sent.filter((each) => each.channel === channel).length;
	return REPLIES[channel]?.[count] ?? '';
}

/** A message the reader sent, kept with the channel it went to. */
export interface Sent extends Message {
	readonly channel: string;
}

/** The newest six messages of a channel, oldest first; the screen shows as many as fit, newest at the bottom. */
export function latest(channel: string, sent: readonly Sent[]): readonly Message[] {
	const own = CHANNELS.find((each) => each.id === channel)?.messages ?? [];
	return [...own, ...sent.filter((each) => each.channel === channel)].slice(-6);
}

/** The page's `<title>`: the guild on its first page, the channel on a channel's page. */
export const titleOf = (channel: string) => (channel ? '#' + channel : GUILD);

/** One sentence for a screen reader after each change. */
export function said(channel: string, sentCount: number): string {
	const where = channel ? `#${channel}` : `the ${GUILD} channel list`;
	const what = sentCount ? ` with your message` : '';
	return `All three show ${where}${what}. Both phones match the web.`;
}
