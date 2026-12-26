// The server starts with the list down; the test brings it up on the client.
export const service = { listDown: true };

export async function loadList(): Promise<ReadonlyArray<string>> {
	await new Promise((resolve) => setTimeout(resolve, 5));
	if (service.listDown) throw new Error('list offline');
	return ['first', 'second'];
}
