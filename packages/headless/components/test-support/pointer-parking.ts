import { commands } from 'vitest/browser';

declare module 'vitest/browser' {
	export interface BrowserCommands {
		parkPointer(): Promise<void>;
	}
}

/**
 * Move the real pointer off the page before a test mounts anything.
 *
 * It rests where the last gesture left it, in the previous file too, and Chromium gives a tree that mounts
 * under it a trusted `pointerover`: a hover nobody performed.
 */
export async function parkPointerClearOfMount(): Promise<void> {
	await commands.parkPointer();
}
