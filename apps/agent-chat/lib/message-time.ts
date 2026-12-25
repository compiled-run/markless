export type TimeFormat = 'locale' | '12-hour' | '24-hour';

const day = new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric' });
const dayAndYear = new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric', year: 'numeric' });

function hours(format: TimeFormat): Intl.DateTimeFormatOptions {
	return format === 'locale' ? {} : { hour12: format === '12-hour' };
}

function clock(format: TimeFormat) {
	return {
		time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', ...hours(format) }),
		dayAndTime: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', ...hours(format) }),
	};
}

let shown: TimeFormat = 'locale';
let formats = clock(shown);

export function timeFormatOf(picked: string): TimeFormat {
	return picked === '12-hour' || picked === '24-hour' ? picked : 'locale';
}

/** How every time from here on is written; whether that is a change. */
export function useTimeFormat(picked: string): boolean {
	const format = timeFormatOf(picked);
	if (format === shown) return false;
	shown = format;
	formats = clock(format);
	return true;
}

export function shortTime(date: Date): string {
	return formats.time.format(date);
}

export function dayAndTime(date: Date): string {
	return formats.dayAndTime.format(date);
}

function midnight(date: Date): number {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** T3's day-aware time: only the hour today, "yesterday at" the day before, the date further back. */
export function messageTime(at: string, now = Date.now()): string {
	const date = new Date(at);
	if (Number.isNaN(date.getTime())) return '';
	const today = new Date(now);
	const daysAgo = Math.round((midnight(today) - midnight(date)) / 86_400_000);
	if (daysAgo <= 0) return shortTime(date);
	if (daysAgo === 1) return `yesterday at ${shortTime(date)}`;
	return `${(date.getFullYear() === today.getFullYear() ? day : dayAndYear).format(date)} ${shortTime(date)}`;
}
