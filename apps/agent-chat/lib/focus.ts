// Where the keyboard goes when a thread or the Changes panel opens and closes, as in T3's app.
let messageBox: HTMLElement | undefined;
let isPanelAsked = false;

/** Remembers the open page's message box; on a wide screen a page opens with it focused. */
export function watchMessageBox(node: HTMLElement): () => void {
	messageBox = node;
	const focused = document.activeElement;
	if (matchMedia('(min-width: 768px)').matches && (!focused || focused === document.body)) node.focus({ preventScroll: true });
	return () => {
		if (messageBox === node) messageBox = undefined;
	};
}

/** Back to the message box, after a pick that changes what the next message works on. */
export function focusMessageBox(): void {
	const behind = messageBox?.closest('[inert]');
	if (!behind) return messageBox?.focus({ preventScroll: true });
	// Asked from a dialog that is closing: the page behind it takes focus once it is let go.
	const freed = new MutationObserver(() => {
		if (behind.hasAttribute('inert')) return;
		freed.disconnect();
		messageBox?.focus({ preventScroll: true });
	});
	freed.observe(behind, { attributeFilter: ['inert'] });
}

/** The panel was opened or closed by a press, not by loading the page. */
export function panelToggled(isOpen: boolean): void {
	isPanelAsked = isOpen;
	if (isOpen) return;
	uncover?.();
	messageBox?.focus({ preventScroll: true });
}

let uncover: (() => void) | undefined;

/** Below 768px the panel lies over the page, so there it is a dialog: Escape closes it and the page behind cannot be reached. */
export function watchPanel(node: HTMLElement, onClose: () => void): () => void {
	const narrow = matchMedia('(max-width: 767.98px)');
	const behind = [...(node.parentElement?.children ?? [])].filter((each): each is HTMLElement => each instanceof HTMLElement && each !== node);
	const cover = (isDialog: boolean) => {
		for (const each of behind) each.inert = isDialog;
		if (isDialog) {
			node.setAttribute('role', 'dialog');
			node.setAttribute('aria-modal', 'true');
		} else {
			node.removeAttribute('role');
			node.removeAttribute('aria-modal');
		}
	};
	const onChange = () => cover(narrow.matches);
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || !narrow.matches || event.defaultPrevented) return;
		// A menu, a picker or a comment being written takes Escape for itself.
		// Markless points event.target at the element that has focus by now, so the picker that just closed is only in the path.
		const from = event.composedPath()[0];
		const taken = from instanceof Element ? from.closest('[role="menu"], [role="dialog"], input, textarea') : null;
		if (taken === null || taken === node) onClose();
	};
	onChange();
	narrow.addEventListener('change', onChange);
	node.addEventListener('keydown', onKeyDown);
	uncover = () => cover(false);
	if (isPanelAsked) node.querySelector('button')?.focus({ preventScroll: true });
	isPanelAsked = false;
	return () => {
		narrow.removeEventListener('change', onChange);
		node.removeEventListener('keydown', onKeyDown);
		cover(false);
		uncover = undefined;
	};
}

/** Where a dialog opened by the app starts. A finger gets the dialog itself, so no on-screen keyboard jumps up. */
export function focusOnOpen(first: HTMLElement | null | undefined): void {
	const start = matchMedia('(pointer: coarse)').matches ? first?.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]') : first;
	const layer = start?.closest('[hidden]');
	if (!layer) return start?.focus({ preventScroll: true });
	// The dialog is still hidden while its contents attach, and a hidden element takes no focus.
	const shown = new MutationObserver(() => {
		if (layer.hasAttribute('hidden')) return;
		shown.disconnect();
		start?.focus({ preventScroll: true });
	});
	shown.observe(layer, { attributeFilter: ['hidden'] });
}

/** While a question shows, Option or Control with a digit picks an answer and types nothing. Workaround: onDocumentKeyDown cannot cancel a key told apart by event.code. */
export function stopDigitKeys(): () => void {
	const onKey = (event: KeyboardEvent) => {
		if ((event.altKey || event.ctrlKey) && !event.metaKey && !event.shiftKey && /^Digit[1-9]$/.test(event.code)) event.preventDefault();
	};
	document.addEventListener('keydown', onKey);
	return () => document.removeEventListener('keydown', onKey);
}

/** Escape goes back one step instead of closing the dialog. Workaround: a dialog hears Escape on its way in, before a handler inside it can take the key. */
export function escapeGoesTo(onEscape: () => void): () => void {
	const onKey = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || event.isComposing) return;
		event.preventDefault();
		onEscape();
	};
	window.addEventListener('keydown', onKey, true);
	return () => window.removeEventListener('keydown', onKey, true);
}
