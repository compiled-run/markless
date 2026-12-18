import { listNotes } from '#server/notes.ts';

export default async function notes() {
	return Response.json(await listNotes());
}
