const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });

const moment = new Intl.DateTimeFormat('en-GB', {
	dateStyle: 'medium',
	timeStyle: 'short',
	timeZone: 'UTC',
});

export function formatMoney(cents: number): string {
	return money.format(cents / 100);
}

export function formatDistance(kilometres: number): string {
	return `${kilometres.toFixed(1)} km`;
}

export function formatTime(time: Date): string {
	return `${moment.format(time)} UTC`;
}
