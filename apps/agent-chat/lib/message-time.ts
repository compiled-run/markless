const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric' });
const dayAndYear = new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric', year: 'numeric' });

function midnight(date: Date): number {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** T3's day-aware time: only the hour today, "yesterday at" the day before, the date further back. */
export function messageTime(at: string, now = Date.now()): string {
	const date = new Date(at);
	if (Number.isNaN(date.getTime())) return '';
	const today = new Date(now);
	const daysAgo = Math.round((midnight(today) - midnight(date)) / 86_400_000);
	if (daysAgo <= 0) return time.format(date);
	if (daysAgo === 1) return `yesterday at ${time.format(date)}`;
	return `${(date.getFullYear() === today.getFullYear() ? day : dayAndYear).format(date)} ${time.format(date)}`;
}
