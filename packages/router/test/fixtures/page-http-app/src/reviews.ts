export type Review = { id: number; text: string };

export async function loadReviews(name: string, page: number): Promise<Review[]> {
	if (import.meta.env.SSR) {
		const { reviews } = await import('../server/db.ts');
		const { signedIn } = await import('../server/session.ts');
		if (!signedIn()) throw new Error('Sign in to read reviews.');
		return reviews(name, page);
	}
	const response = await fetch(`/api/reviews/${encodeURIComponent(name)}?page=${page}`);
	if (!response.ok) throw new Error(await response.text());
	return response.json();
}
