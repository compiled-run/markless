import { items } from '../src/store.ts';
export default function list() {
	return Response.json({ owner: { username: 'kody' }, items });
}
