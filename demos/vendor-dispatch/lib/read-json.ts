import * as v from 'valibot';
import { ErrorBody } from './validate.ts';

export async function getJson<Schema extends v.GenericSchema>(
	path: string,
	schema: Schema,
	signal?: AbortSignal,
): Promise<v.InferOutput<Schema>> {
	return await readJson(await reach(path, { signal }), schema);
}

export async function reach(path: string, init: RequestInit): Promise<Response> {
	try {
		return await fetch(path, init);
	} catch (error) {
		if (init.signal?.aborted) throw error;
		throw new Error('Could not reach the server. Check the connection and try again.');
	}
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
	if (parsed.success) return parsed.output.message;
	return 'The server could not answer. Try again.';
}
