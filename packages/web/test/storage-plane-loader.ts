// A compiled module that reaches a storage() cell installs this loader; tests that drive the runtime directly install it here.
export function installStoragePlaneLoader(): void {
	(globalThis as { __marklessStoragePlane?: () => Promise<unknown> }).__marklessStoragePlane ??= () =>
		import('../src/fns/storage-plane.ts');
}
