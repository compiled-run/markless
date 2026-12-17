export async function loadForecast(): Promise<{ readonly degrees: number }> {
	if (import.meta.env.SSR) return (await import('../server/forecast.ts')).forecast();
	return (await (await fetch('/api/forecast')).json()) as { degrees: number };
}
