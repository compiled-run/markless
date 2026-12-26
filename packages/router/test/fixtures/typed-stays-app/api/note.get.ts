import { noteOnServer } from '../src/store.ts';

export default function read() {
	return Response.json(noteOnServer());
}
