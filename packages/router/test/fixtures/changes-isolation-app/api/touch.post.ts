// A write that changes nothing any page shows: open pages still hear that something changed.
export default function touch() {
	return new Response(null, { status: 204 });
}
