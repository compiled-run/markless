export function twice(word: string): string {
	return `${word} ${word}`;
}

export function blobOf(word: string): Blob {
	return new Blob([word]);
}
