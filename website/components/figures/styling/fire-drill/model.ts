// The landlord's two coats of door paint, and the sentence the live region speaks after each change.
export type Coat = 'purple' | 'yellow';

export const START: Coat = 'purple';

export function other(coat: Coat): Coat {
	return coat === 'purple' ? 'yellow' : 'purple';
}

export function describeAlarm(on: boolean): string {
	if (on) return 'The fire alarm is pulled. Its red light flashes on every floor, the tenant’s floor too.';
	return 'The alarm is reset. The red light is off on every floor.';
}

export function describeCoat(coat: Coat): string {
	return `The landlord paints his doors ${coat}. The tenant’s doors stay green.`;
}

export const RESET = 'Back as it started: the alarm is off and the landlord’s doors are purple.';
