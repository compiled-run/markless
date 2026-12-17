/** The header only the deploy target's own call to the due route carries; its value never leaves the process. */
export const WAKE_HEADER = 'x-markless-wake';

// Api files and the server entry are separate bundles in one process or isolate, so the secret lives on globalThis.
const WAKE_SECRET = Symbol.for('@markless/router/wake-secret');

export function wakeSecret(): string {
	const scope = globalThis as { [WAKE_SECRET]?: string };
	return (scope[WAKE_SECRET] ??= crypto.randomUUID() + crypto.randomUUID());
}

/** Whether a request carries this process's wake secret, compared in time that does not depend on where it differs. */
export function carriesWakeSecret(request: Request | undefined): boolean {
	const marker = request?.headers.get(WAKE_HEADER);
	const secret = wakeSecret();
	if (!marker || marker.length !== secret.length) return false;
	let differs = 0;
	for (let index = 0; index < secret.length; index++)
		differs |= marker.charCodeAt(index) ^ secret.charCodeAt(index);
	return differs === 0;
}
