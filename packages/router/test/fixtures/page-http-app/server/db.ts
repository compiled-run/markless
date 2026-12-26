import { DatabaseSync } from 'node:sqlite';
import type { Review } from '../src/reviews.ts';

const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE reviews (id INTEGER PRIMARY KEY, recipe TEXT, text TEXT)');
const add = db.prepare('INSERT INTO reviews (recipe, text) VALUES (?, ?)');
for (const text of ['Lovely and lemony', 'Too sweet for me', 'Made it twice', 'Needs more zest'])
	add.run('lemon-cake', text);

export async function reviews(recipe: string, page: number): Promise<Review[]> {
	const query = db.prepare('SELECT id, text FROM reviews WHERE recipe = ? ORDER BY id LIMIT 2 OFFSET ?');
	return query.all(recipe, (page - 1) * 2) as Review[];
}
