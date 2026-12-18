const scope = globalThis as { ownTimerToken?: string };
let token: string | undefined;

// One value per module copy: a route and the app's object read the same one only if they share this module.
export function moduleToken(): string {
	return (token ??= crypto.randomUUID());
}

// One value per isolate, for comparison: shared whatever the module copies.
export function isolateToken(): string {
	return (scope.ownTimerToken ??= crypto.randomUUID());
}
