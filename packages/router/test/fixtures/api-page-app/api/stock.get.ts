export default function stock() {
	return Response.json({ stock: 3 }, { headers: { 'x-stock': 'counted' } });
}
