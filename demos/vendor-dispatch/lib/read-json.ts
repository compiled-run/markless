import * as v from 'valibot';
import { ErrorBody } from './validate.ts';

export async function getJson<Schema extends v.GenericSchema>(
	path: string,
	schema: Schema,
	signal?: AbortSignal,
): Promise<v.InferOutput<Schema>> {
	return await readJson(await fetch(path, { signal }), schema);
}

export async function readJson<Schema extends v.GenericSchema>(
	response: Response,
	schema: Schema,
): Promise<v.InferOutput<Schema>> {
	if (!response.ok) throw new Error(await errorMessage(response));
	return v.parse(schema, await response.json());
}

async function errorMessage(response: Response): Promise<string> {
	const body: unknown = await response.json().catch(() => null);
	const parsed = v.safeParse(ErrorBody, body);
	if (parsed.success) return parsed.output.error;
	return `The server answered ${response.status} ${response.statusText}`;
}
