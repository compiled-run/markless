// What switching the street lamp does, as the sentence the live region speaks after each change.
export function describeNight(night: boolean): string {
	if (night) return 'The lamp is on, and the street now has the class night. The cottage’s own rule lights its windows; the street’s curtains close on its own houses only.';
	return 'The lamp is off, and the street no longer has the class night. The curtains open and the cottage’s windows go dark.';
}

export const RESET = 'Back as it started: daytime, and the lamp is off.';
