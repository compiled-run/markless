// Keys of the terminals and of what lies around them. After T3 Code's keybindings.ts and its defaults (MIT).
import { resolveEventKeys, type ShortcutEventLike } from '@t3tools/shared/keybindingMatching';
import { isMacPlatform } from '@t3tools/shared/keybindings';

export type TerminalCommand = 'toggle' | 'beside' | 'stacked' | 'new' | 'close' | 'previous' | 'next';

const isPlatformMac = () => isMacPlatform(navigator.platform);

const SHOWN_KEYS: Readonly<Partial<Record<TerminalCommand, readonly [mac: string, other: string]>>> = {
	toggle: ['⌘J', 'Ctrl+J'],
	beside: ['⌘D', 'Ctrl+D'],
	stacked: ['⇧⌘D', 'Ctrl+Shift+D'],
	new: ['⌘N', 'Ctrl+N'],
	close: ['⌘W', 'Ctrl+W'],
};

export function labelWithKeys(label: string, command: TerminalCommand): string {
	const keys = SHOWN_KEYS[command]?.[isPlatformMac() ? 0 : 1];
	return keys ? `${label} (${keys})` : label;
}

export function terminalCommand(event: ShortcutEventLike, isInTerminal: boolean, isMac = isPlatformMac()): TerminalCommand | null {
	const keys = resolveEventKeys(event);
	const hasMod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
	if (hasMod && !event.altKey && !event.shiftKey && keys.has('j')) return 'toggle';
	if (!isInTerminal) return null;
	const cycles = isMac ? hasMod && event.shiftKey && !event.altKey : hasMod && event.altKey && !event.shiftKey;
	if (cycles && keys.has('[')) return 'previous';
	if (cycles && keys.has(']')) return 'next';
	if (!hasMod || event.altKey) return null;
	if (keys.has('d')) return event.shiftKey ? 'stacked' : 'beside';
	if (event.shiftKey) return null;
	if (keys.has('n')) return 'new';
	return keys.has('w') ? 'close' : null;
}

export function isChangesKey(event: ShortcutEventLike, isMac = isPlatformMac()): boolean {
	const hasMod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
	return hasMod && !event.altKey && !event.shiftKey && resolveEventKeys(event).has('d');
}

export function isFindKey(event: ShortcutEventLike, isMac = isPlatformMac()): boolean {
	if (event.altKey || !resolveEventKeys(event).has('f')) return false;
	return isMac ? event.metaKey && !event.ctrlKey && !event.shiftKey : event.ctrlKey && event.shiftKey && !event.metaKey;
}

/** What a shell reads for a key the browser would keep: by word, to the ends of the line, delete to its start, clear. */
export function shellKeys(event: ShortcutEventLike, isFullScreenProgram: boolean, isMac = isPlatformMac()): string | null {
	const { key, metaKey, ctrlKey, altKey, shiftKey } = event;
	if (shiftKey) return null;
	const only = { alt: altKey && !metaKey && !ctrlKey, meta: isMac && metaKey && !altKey && !ctrlKey, ctrl: ctrlKey && !metaKey && !altKey };
	if (!isFullScreenProgram && (key === 'ArrowLeft' || key === 'ArrowRight')) {
		const isBack = key === 'ArrowLeft';
		if (only.alt) return isBack ? '\u001bb' : '\u001bf';
		if (only.meta) return isBack ? '\u0001' : '\u0005';
	}
	if (key === 'Backspace' && only.meta) return '\u0015';
	const letter = key.toLowerCase();
	return (letter === 'l' && only.ctrl) || (letter === 'k' && only.meta) ? '\u000c' : null;
}
