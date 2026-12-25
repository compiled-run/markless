import { noteOnServer } from '../src/store.ts';

// The server words the title its own way, so a field that follows it can be told from one that does not.
export default async function save({ request }: { request: Request }) {
	const form = await request.formData();
	if (form.get('title') === 'refused') return new Response('Not today.', { status: 422, headers: { 'content-type': 'text/plain' } });
	const note = noteOnServer();
	note.saves++;
	note.title = `${form.get('title')} (${note.saves})`;
	note.done = form.has('done');
	return new Response(null, { status: 303, headers: { location: new URL(request.url).searchParams.get('to') ?? '/note' } });
}
