import { PostgresError } from 'postgres';
import { conflict, notFound } from '../lib/validate.ts';

export class NotFoundError extends Error {}

export class ConflictError extends Error {}

export function errorResponse(error: unknown): Response {
	if (error instanceof NotFoundError) return notFound(error.message);
	if (error instanceof ConflictError) return conflict(error.message);
	throw error;
}

export function violates(error: unknown, constraint: string): boolean {
	return error instanceof PostgresError && error.constraint_name === constraint;
}
