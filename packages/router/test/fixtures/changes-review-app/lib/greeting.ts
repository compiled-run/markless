export async function loadGreeting(): Promise<{ language: string; text: string }> {
	if (import.meta.env.SSR) return (await import('../server/language.ts')).greeting();
	return (await (await fetch('/api/greeting')).json()) as { language: string; text: string };
}
