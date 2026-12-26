export default async function save(): Promise<Response> {
	await new Promise((resolve) => setTimeout(resolve, 1200));
	return Response.json({ saved: true });
}
