import * as v from 'valibot';

export const ErrorBody = v.object({
	error: v.string(),
	fields: v.optional(v.record(v.string(), v.array(v.string()))),
});

export async function readBody<Schema extends v.GenericSchema>(request: Request, schema: Schema) {
	const body: unknown = await request.json().catch(() => undefined);
	return v.safeParse(schema, body);
}

export function readQuery<Schema extends v.GenericSchema>(url: URL, schema: Schema) {
	return v.safeParse(schema, Object.fromEntries(url.searchParams));
}

export function reply<Schema extends v.GenericSchema>(
	schema: Schema,
	value: v.InferInput<Schema>,
	status = 200,
) {
	return Response.json(v.parse(schema, value), { status });
}

export function badRequest(issues: [v.BaseIssue<unknown>, ...v.BaseIssue<unknown>[]]) {
	const { root, nested } = v.flatten(issues);
	const body = { error: root?.[0] ?? 'Invalid request', fields: nested ?? {} };
	return Response.json(body, { status: 400 });
}

export function unauthorized() {
	return Response.json({ error: 'Not authorized' }, { status: 401 });
}

export function notFound(message: string) {
	return Response.json({ error: message }, { status: 404 });
}

export function conflict(message: string) {
	return Response.json({ error: message }, { status: 409 });
}
