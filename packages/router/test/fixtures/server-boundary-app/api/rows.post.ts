import { addRow } from '../server/rows.ts';

export default function add() {
	addRow();
	return Response.json({ added: true });
}
