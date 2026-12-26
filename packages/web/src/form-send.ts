import type { ProtocolSubmitEventFacts } from '@markless/serializer/protocol';
import { IN_PLACE_LOCATION_HEADER, IN_PLACE_REQUEST_HEADER } from './fns/in-place-headers.ts';
import { EDITED_FIELDS } from './inline/in-place-navigation.ts';
import type { KeptSubmission } from './inline/sync-policy-core.ts';
import { followed } from './resume-return-reask.ts';
import { holdSubmit } from './submit-hold.ts';

// Loaded on the first submit sent in place. A field named like a form property shadows it, so the form is read through its prototype.

// The browser sends each line break in a field as CRLF.
const crlf = (value: string) => value.replace(/\r\n|\r|\n/g, '\r\n');

// The body the browser would send for this enctype, so the route reads the same request with JavaScript on or off.
function body(data: FormData, enctype: string): FormData | string {
	if (enctype === 'multipart/form-data') return data;
	const pairs = [...data].map(([name, value]) => [
		crlf(name),
		crlf(typeof value === 'string' ? value : value.name),
	]);
	if (enctype === 'text/plain')
		return pairs.map(([name, value]) => `${name}=${value}\r\n`).join('');
	return new URLSearchParams(pairs).toString();
}

// A failed answer's own words: a JSON body's message, or a plain-text body; anything else, its status line.
async function failure(response: Response): Promise<Error> {
	const type = response.headers.get('content-type') ?? '';
	const said: unknown = await (
		type.includes('json')
			? response.json().then((json: { message?: unknown } | null) => json?.message)
			: type.startsWith('text/plain')
				? response.text()
				: Promise.resolve(undefined)
	).catch(() => undefined);
	return new Error(
		typeof said === 'string' && said ? said : response.statusText || `HTTP ${response.status}`,
	);
}

// What each form is sending: a press made before this code had loaded was not cancelled as a repeat, so it is told by what it carried.
const sending = new WeakMap<HTMLFormElement, ReadonlyArray<{ readonly by: HTMLElement | null; readonly data: string }>>();

const pageKey = (url: URL) => url.pathname + url.search;

// A click on a link to the page: the router, when the app has one, swaps it in place; otherwise the browser loads it.
// `edited` are the fields changed since the save was sent: they outrank the page it leads to as well.
function follow(url: URL, edited: ReadonlySet<EventTarget>): void {
	const link = document.createElement('a');
	link.href = url.href;
	link.hidden = true;
	document.body.append(link);
	try {
		link.click();
		// The router starts this set in the click, or finds it here when its code is still loading.
		const page = document as { [EDITED_FIELDS]?: Set<EventTarget> };
		if (!page[EDITED_FIELDS]) {
			page[EDITED_FIELDS] = new Set();
			addEventListener('input', (event) => page[EDITED_FIELDS]!.add(event.target!), true);
		}
		for (const field of edited) page[EDITED_FIELDS]!.add(field);
	} finally {
		link.remove();
	}
}

/**
 * Sends a submission the browser would have sent as a same-origin POST, from inside its dispatch so the save refreshes
 * what is shown, and rejects with the route's message. `sent` is what the form carried at the press. `held` hears the hold's end once the submission is held, as a
 * running handler's is. On success it does what the browser's answer would have shown: a redirect to another page of
 * this site is followed in place, one to another site loads it, and otherwise the form shows fresh unless its fields
 * are bound to state. The app's api/ wrapper answers a marked request's redirect without the browser following it.
 */
export async function sendInPlace(
	event: SubmitEvent,
	kept: KeptSubmission,
	record: ProtocolSubmitEventFacts,
	sent: string,
	held: (end: () => void) => void,
): Promise<void> {
	const form = event.target as HTMLFormElement;
	const by = event.submitter;
	const now = { by, data: carried(kept.data) },
		others = sending.get(form) ?? [];
	if (others.some((other) => other.by === by && other.data === now.data)) return;
	sending.set(form, [...others, now]);
	const end = holdSubmit(form, by, sent, record.authoredSubmitAriaDisabled);
	held(() => {
		sending.set(form, sending.get(form)!.filter((other) => other !== now));
		end();
	});
	const edited = new Set<EventTarget>();
	const note = (event: Event) => edited.add(event.target!);
	addEventListener('input', note, true);
	try {
		await send(form, by, kept, record, edited);
	} finally {
		removeEventListener('input', note, true);
	}
}

async function send(
	form: HTMLFormElement,
	by: HTMLElement | null,
	kept: KeptSubmission,
	record: ProtocolSubmitEventFacts,
	edited: ReadonlySet<EventTarget>,
): Promise<void> {
	const relList = Object.getOwnPropertyDescriptor(
		HTMLFormElement.prototype,
		'relList',
	)!.get!.call(form) as DOMTokenList;
	const response = await fetch(kept.action, {
		method: 'POST',
		body: body(kept.data, kept.enctype),
		headers: {
			[IN_PLACE_REQUEST_HEADER]: '1',
			// FormData sets its own multipart type and boundary; a string body says what it is.
			...(kept.enctype !== 'multipart/form-data' && {
				'content-type':
					kept.enctype === 'text/plain'
						? 'text/plain'
						: 'application/x-www-form-urlencoded',
			}),
		},
		...(relList.contains('noreferrer') && { referrerPolicy: 'no-referrer' as const }),
	});
	if (!response.ok) throw await failure(response);
	void response.body?.cancel().catch(() => {});
	const pointed = response.headers.get(IN_PLACE_LOCATION_HEADER);
	// A route the wrapper does not answer lets fetch follow its redirect, as before.
	const landed =
		pointed !== null
			? new URL(pointed, response.url || kept.action)
			: response.redirected
				? new URL(response.url)
				: undefined;
	// Nothing shown here is asked again when the answer took the page elsewhere.
	let left = !!landed;
	try {
		// Only a web address is followed: a javascript: or data: location would run on this page, which a native submit never does.
		if (landed && landed.protocol !== 'http:' && landed.protocol !== 'https:')
			throw new Error('The save answered with a redirect that is not a web address.');
		if (landed && landed.origin !== location.origin) return location.assign(landed.href);
		// Fields changed since the press hold what the person typed next, so they are kept.
		const fresh = record.inPlaceSubmit === 'reset' && unchanged(form, by, kept.data);
		if (landed && pageKey(landed) !== pageKey(new URL(location.href))) {
			follow(landed, edited);
			// A page updated in place commits the address in the click and stays; any other page is swapped or loaded later.
			if (pageKey(new URL(location.href)) !== pageKey(landed)) return;
		}
		left = false;
		if (fresh) HTMLFormElement.prototype.reset.call(form);
	} finally {
		followed.get(response)?.(left);
	}
}

const carried = (data: FormData) =>
	JSON.stringify(
		[...data].map(([name, value]) =>
			typeof value === 'string' ? [name, value] : [name, value.name, value.size, value.lastModified],
		),
	);

function unchanged(form: HTMLFormElement, by: HTMLElement | null, sent: FormData): boolean {
	try {
		return carried(new FormData(form, by)) === carried(sent);
	} catch {
		return false;
	}
}
