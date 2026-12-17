const boards = new Map<string, string[]>([
	['a', ['first']],
	['b', ['second']],
]);

export function cards(id: string): string[] {
	return [...(boards.get(id) ?? [])];
}

export function addCard(id: string, card: string): void {
	boards.get(id)?.push(card);
}
