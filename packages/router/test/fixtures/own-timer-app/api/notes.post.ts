// A write that touches no deadline.
export default function addNote() {
	return Response.json({ noted: true });
}
