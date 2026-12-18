export function later(ms: number, text: string): Promise<{ text: string }> {
	return new Promise((done) => setTimeout(() => done({ text }), ms));
}
