import type { KeptSubmission } from './sync-policy-core.ts';

/**
 * A press whose code could not be imported. A form kept from the browser goes back to it. When a deploy removed the
 * code from the server, the page loads again, once per file; otherwise the failure is thrown on.
 *
 * A press that leaves by itself, by a link or a form the browser sends, never reloads. Nor does one no handler claimed
 * (`unclaimed`), such as typing in a plain field, unless it is a click on a button. The files the page preloads are
 * asked for too: one of them can be gone when `url` is not. A question that gets no answer is the last: the visitor is
 * leaving, or offline.
 *
 * The inline boot embeds this function's source, so it reads only its arguments and the document, and names only
 * itself; comments stay outside its body, which ships as text.
 */
export async function reloadForGoneFiles(
	url: string,
	event: Event | 0,
	unclaimed: boolean,
	error: unknown,
): Promise<void> {
	const kept =
		event &&
		(await (event as Event & { readonly __mKept?: Promise<KeptSubmission | undefined> })
			.__mKept);
	if (kept) kept.native();
	else if (event && sessionStorage.mlChunkReload != url) {
		const at = (event.target as Element).closest<HTMLButtonElement & HTMLAnchorElement>(
			'a[href],button,input',
		);
		if (
			(event.defaultPrevented ||
				!(event.type == 'submit' || at?.href || (at?.form && at.type == 'submit'))) &&
			(!unclaimed || (at?.localName == 'button' && event.type == 'click'))
		)
			for (const file of [
				{ href: url },
				...document.querySelectorAll<HTMLLinkElement>('link[crossorigin]'),
			])
				if (
					!(await fetch(file.href, { method: 'HEAD', cache: 'no-store' }).then(
						(answer) => answer.ok,
						() => {
							throw error;
						},
					))
				) {
					sessionStorage.mlChunkReload = url;
					return location.reload();
				}
	}
	throw error;
}
