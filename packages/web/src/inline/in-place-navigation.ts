/** The window property holding the GET submit check, written only by pages with a form whose GET submits are followed in place. */
export const IN_PLACE_NAVIGATION = '__mGo';

/** The document property holding the fields changed since the last navigation was asked for; its swap leaves them alone. */
export const EDITED_FIELDS = '__mEdited';

/**
 * The address a same-origin GET submit in this tab would load (a submit event a script dispatched loads nothing, so it is left alone), with the fields whose value is empty left out; otherwise
 * undefined. With `later`, it waits until the event has passed every listener and, if none cancelled it, keeps the
 * submit from the browser and clicks a link to that address, which the router takes as it takes any link. The inline
 * boot embeds this function's source, so it reads only the event and the document, and names only itself; comments stay
 * outside its body, which ships as text. It starts the set of edited fields, because the router's code may still be loading. A field named like a form property shadows it on the element, so the form is
 * read through its prototype.
 */
export function inPlaceNavigation(event: SubmitEvent, later?: boolean): string | undefined {
	const form = event.target as HTMLFormElement;
	const by = event.submitter as HTMLButtonElement | HTMLInputElement | null;
	const own = (name: string) =>
		Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, name)!.get!.call(form);
	const chosen = (name: string, property: string) =>
		by && by.hasAttribute('form' + name) ? (by as typeof by & Record<string, string>)[property] : own(name);
	if (later) {
		const marked = event as SubmitEvent & { __mGo?: 1 };
		if (marked.__mGo) return;
		marked.__mGo = 1;
		const late = (seen: Event) => {
			if (seen !== event) return;
			removeEventListener('submit', late);
			const address = inPlaceNavigation(event);
			if (!address) return;
			event.preventDefault();
			const page = document as Document & { __mEdited?: Set<EventTarget> };
			if (!page.__mEdited) addEventListener('input', (typed) => page.__mEdited!.add(typed.target!), true);
			page.__mEdited = new Set();
			const link = document.body.appendChild(document.createElement('a'));
			link.href = address;
			link.click();
			link.remove();
		};
		addEventListener('submit', late);
		setTimeout(() => removeEventListener('submit', late));
		return;
	}
	const target: string | null | undefined =
		chosen('target', 'formTarget') || document.querySelector('base[target]')?.getAttribute('target');
	const address = new URL(chosen('action', 'formAction'));
	if (
		!event.isTrusted ||
		event.defaultPrevented ||
		chosen('method', 'formMethod') != 'get' ||
		(target && target.toLowerCase() != '_self') ||
		own('relList').contains('external') ||
		address.origin != location.origin
	)
		return;
	address.search =
		new URLSearchParams(
			[...new FormData(form, by)].flatMap(([name, value]) => {
				const text = typeof value == 'string' ? value : value.name;
				return text ? [[name, text.replace(/\r?\n|\r/g, '\r\n')]] : [];
			}),
		) + '';
	return address.href;
}
