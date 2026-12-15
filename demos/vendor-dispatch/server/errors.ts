import { conflict, notFound } from '../lib/validate.ts';

export class NotFoundError extends Error {}

export class ConflictError extends Error {}

export function errorResponse(error: unknown): Response {
	if (error instanceof NotFoundError) return notFound(error.message);
	if (error instanceof ConflictError) return conflict(error.message);
	throw error;
}
