import { addSlowRow } from '../server/slow-rows.ts';

export default function add() {
	addSlowRow();
	return Response.json({ added: true });
}
