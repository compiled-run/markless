// @ts-nocheck: each reads a global no engine has, only past a check, so the web and both phones take the same branch.
export function joined(): string {
	return typeof NoSuchRef === 'undefined' || typeof NoSuchRegistry === 'undefined'
		? 'plain'
		: String(new NoSuchRegistry(new NoSuchRef({})));
}

export function onTheGlobal(): string {
	return typeof globalThis.NoSuchClock === 'undefined' || NoSuchClock.now() > 0 ? 'no clock' : 'clock';
}

export function inTheGlobal(): string {
	return 'NoSuchClock' in globalThis ? String(NoSuchClock.now()) : 'not in';
}

export function tried(): string {
	try {
		return String(new NoSuchStream());
	} catch {
		return 'caught';
	}
}
