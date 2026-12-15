import * as v from 'valibot';

export const ErrorBody = v.object({
	message: v.string(),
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
	const message = root?.[0] ?? 'Some fields need correcting';
	return Response.json({ message, fields: nested ?? {} }, { status: 400 });
}

export function unauthorized() {
	return failure(401, 'Not authorized');
}

export function notFound(message: string) {
	return failure(404, message);
}

export function conflict(message: string) {
	return failure(409, message);
}

export function failure(status: number, message: string) {
	return Response.json({ message }, { status });
}
