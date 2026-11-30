// Internal until the owner approves the author surface: no package entry exports it.
const APP_NAME = /^[A-Za-z][A-Za-z0-9-]*$/;

/** Shows the named app's page in place; the server fills the spot before the page is sent. */
export function app(name: string): string {
	if (!APP_NAME.test(name))
		throw new Error(
			`MARKLESS_APP_NAME_INVALID: app(${JSON.stringify(name)}) names an app with letters, digits and dashes, starting with a letter.`,
		);
	return appSlot(name);
}

// Fresh per server process, so text a page shows can never spell a slot.
const SLOT_KEY = globalThis.crypto.randomUUID();

/** The text app() renders, which the joining server replaces with the app's page. */
export function appSlot(name: string): string {
	return `markless-app:${SLOT_KEY}:${name}:`;
}
