import type { LoadReports } from '../load-reports.ts';
import { marklessSsrAsyncArm } from './ssr.ts';

/** The arm of a @try written without @catch: a failure leaves its place empty, so the host is told. */
export function marklessSsrUncaughtArm(
	snapshot: { readonly status?: string; readonly error?: unknown },
	renderContext: { readonly streaming?: Partial<LoadReports> } | undefined,
) {
	if (snapshot.status === 'rejected') renderContext?.streaming?.loadUncaught?.(snapshot.error);
	return marklessSsrAsyncArm(snapshot);
}
