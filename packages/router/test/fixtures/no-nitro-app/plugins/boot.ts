const store = globalThis as typeof globalThis & { __noNitroBooted?: string };

export function bootedBy(): string | undefined {
	return store.__noNitroBooted;
}

export default function boot() {
	store.__noNitroBooted = 'plugin';
}
