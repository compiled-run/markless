import * as v from 'valibot';

export const ErrorBody = v.object({
	message: v.string(),
	fields: v.optional(v.record(v.string(), v.array(v.string()))),
});

type Issues = [v.BaseIssue<unknown>, ...v.BaseIssue<unknown>[]];

type Read<Schema extends v.GenericSchema> =
	| { success: true; output: v.InferOutput<Schema> }
	| { success: false; issues: Issues };

type BodySchema = v.GenericSchema & { readonly entries: v.ObjectEntries };

const JsonObject = v.custom<Record<string, unknown>>(
	(body) => typeof body === 'object' && body !== null && !Array.isArray(body),
	'Send the body as a JSON object',
);

const OneValueEach = v.record(v.string(), v.string('Give this only once'));

export async function readBody<Schema extends BodySchema>(
	request: Request,
	schema: Schema,
	formSchema: v.GenericSchema<unknown, v.InferOutput<Schema>> = schema,
): Promise<Read<Schema>> {
	if (sentByForm(request)) {
		return v.safeParse(formSchema, Object.fromEntries(await request.formData()));
	}

	const body = v.safeParse(JsonObject, await request.json().catch(() => undefined));
	if (!body.success) return body;

	const everyField = Object.fromEntries(
		Object.keys(schema.entries).map((name) => [name, undefined]),
	);
	return v.safeParse(schema, { ...everyField, ...body.output });
}

export function sentByForm(request: Request): boolean {
	const type = request.headers.get('content-type') ?? '';
	return type.startsWith('application/x-www-form-urlencoded');
}

export function replyOrGoBack<Schema extends v.GenericSchema>(
	request: Request,
	schema: Schema,
	value: v.InferInput<Schema>,
	status = 200,
) {
	if (!sentByForm(request)) return reply(schema, value, status);
	return seeOther(pageBefore(request));
}

export function seeOther(location: string) {
	return new Response(null, { status: 303, headers: { location } });
}

export function readQuery<Schema extends v.GenericSchema>(url: URL, schema: Schema): Read<Schema> {
	const query: Record<string, string | string[]> = {};
	for (const name of new Set(url.searchParams.keys())) {
		const values = url.searchParams.getAll(name);
		query[name] = values.length === 1 ? values[0] : values;
	}
	const single = v.safeParse(OneValueEach, query);
	if (!single.success) return single;

	return v.safeParse(schema, single.output);
}

export function reply<Schema extends v.GenericSchema>(
	schema: Schema,
	value: v.InferInput<Schema>,
	status = 200,
) {
	return Response.json(v.parse(schema, value), { status });
}

export function badRequest(issues: Issues) {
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

function pageBefore(request: Request): string {
	const referrer = request.headers.get('referer');
	if (referrer === null) return '/';
	const page = new URL(referrer);
	if (page.origin !== new URL(request.url).origin) return '/';
	return page.pathname + page.search;
}
