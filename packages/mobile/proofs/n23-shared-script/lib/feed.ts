// A library the app hands callbacks to: it calls back from timers, and answers a question asynchronously.
export function watch(onView: (view: { ticks: number }) => void): void {
	let ticks = 0;
	const next = () => {
		ticks += 1;
		onView({ ticks });
		if (ticks < 3) setTimeout(next, 1500);
	};
	setTimeout(next, 1500);
}

export async function ask(text: string): Promise<{ ok: boolean; answer: string }> {
	await Promise.resolve();
	return text === '' ? { ok: false, answer: 'no' } : { ok: true, answer: 'yes' };
}
