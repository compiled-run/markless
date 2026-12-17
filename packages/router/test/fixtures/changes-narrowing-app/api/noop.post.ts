// A route that changes nothing, such as a search or a page-view beacon, that anyone may POST to.
export default function noop() {
	return Response.json({ ok: true });
}
