import { addPageRow } from '../server/pages.ts';

export default function add() {
	addPageRow();
	return Response.json({ added: true });
}
