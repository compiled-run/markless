// When Enter sends a message and when it starts a new line: T3's three choices.
export type SendKey = 'enter' | 'mod-enter-multiline' | 'mod-enter';

export function sendKeyOf(picked: string): SendKey {
	return picked === 'mod-enter-multiline' || picked === 'mod-enter' ? picked : 'enter';
}

/** Whether Enter needs Command or Control to send this text. */
export function needsModifier(picked: string, text: string): boolean {
	const key = sendKeyOf(picked);
	return key === 'mod-enter' || (key === 'mod-enter-multiline' && text.includes('\n'));
}
