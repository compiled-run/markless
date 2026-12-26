export async function loadJob(channel: string, signal: AbortSignal): Promise<{ count: number }> {
	if (import.meta.env.SSR) {
		const { read } = await import('../server/channels.ts');
		return read(channel);
	}
	const response = await fetch(`/api/job/${channel}`, { signal });
	return (await response.json()) as { count: number };
}
