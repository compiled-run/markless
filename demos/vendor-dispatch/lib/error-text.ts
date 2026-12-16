export function errorReason(error: unknown): string {
	if (error instanceof Error && error.message !== '') return withoutFullStop(error.message);
	return 'the server did not say why';
}

function withoutFullStop(text: string): string {
	if (text.endsWith('.')) return text.slice(0, -1);
	return text;
}
