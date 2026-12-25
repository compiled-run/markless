import { instance } from '../server/pool.ts';

export default function pool() {
	return Response.json({ instance });
}
