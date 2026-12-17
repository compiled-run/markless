const service = () => process.env.FORECAST_URL ?? 'http://127.0.0.1:9';

export async function forecast(): Promise<{ readonly degrees: number }> {
	return (await (await fetch(`${service()}/now`)).json()) as { degrees: number };
}

export async function warmer(): Promise<void> {
	await fetch(`${service()}/warmer`, { method: 'POST' });
}
