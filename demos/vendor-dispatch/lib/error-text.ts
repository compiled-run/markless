export function errorReason(error: unknown): string {
	if (error instanceof Error && error.message !== '') return error.message;
	return 'the server did not say why';
}
