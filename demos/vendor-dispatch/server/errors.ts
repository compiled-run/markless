import { PostgresError } from 'postgres';
import { failure } from '../lib/validate.ts';

export class NotFoundError extends Error {}

export class ConflictError extends Error {}

type Explained = { status: number; message: string };

const unreachable = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'CONNECT_TIMEOUT'];
const busyStates = ['55P03', '57014'];

export async function respond(work: () => Promise<Response>): Promise<Response> {
	try {
		return await work();
	} catch (error) {
		const { status, message } = explain(error);
		return failure(status, message);
	}
}

export async function plainly<Value>(work: () => Promise<Value>): Promise<Value> {
	try {
		return await work();
	} catch (error) {
		throw new Error(explain(error).message);
	}
}

export function violates(error: unknown, constraint: string): boolean {
	return error instanceof PostgresError && error.constraint_name === constraint;
}

function explain(error: unknown): Explained {
	if (error instanceof NotFoundError) return { status: 404, message: error.message };
	if (error instanceof ConflictError) return { status: 409, message: error.message };

	console.error(error);
	if (isDatabaseUnavailable(error)) {
		return { status: 503, message: 'The database is not answering. Try again in a moment.' };
	}
	if (isDatabaseBusy(error)) {
		return { status: 503, message: 'The database is busy. Try again in a moment.' };
	}
	return { status: 500, message: 'Something went wrong on the server. Try again.' };
}

function isDatabaseBusy(error: unknown): boolean {
	return error instanceof PostgresError && busyStates.includes(error.code);
}

function isDatabaseUnavailable(error: unknown): boolean {
	if (error instanceof PostgresError) return isUnavailableState(error.code);
	if (!(error instanceof Error) || !('code' in error)) return false;
	return typeof error.code === 'string' && unreachable.includes(error.code);
}

function isUnavailableState(code: string): boolean {
	return code.startsWith('08') || code.startsWith('57P') || code === '53300';
}
