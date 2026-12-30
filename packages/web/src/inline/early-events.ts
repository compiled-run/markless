import { PROTOCOL_EVENT_HOST_ATTRIBUTE } from '@markless/serializer/protocol';

export type EarlyEventRoot = HTMLElement & {
	/** One per kept event; the boot runs each with its dispatcher. Functions, so what a kept event needs stays out of the boot. */
	__marklessEarlyEvents?: Array<(dispatch: (event: Event) => unknown) => void> | 0;
};

/** Returns, for a press held for its guard, what repeats the browser's action if the guard let it go. */
type EarlyPolicy = (event: Event, target: Element, root: Element) => (() => void) | void;

/** On the document while it captures; minifying keeps the name, so a host finds the script by it. */
export const EARLY_CAPTURE_PROPERTY = '__marklessEarlyCapture';

/** The capture as authored; a build serves it minified. */
export function authoredEarlyCaptureSource(): string {
	return captureEarlyEvents.toString();
}

/** What cancels an early press, as authored; a build serves it minified. */
export function authoredEarlyPolicySource(): string {
	return createEarlyPolicy.toString();
}

/** `policy`: only for a page whose handlers can cancel an event. */
export function createEarlyEventCaptureSource(
	eventNames: readonly string[],
	capture = authoredEarlyCaptureSource(),
	policy?: string,
): string {
	const cancels = policy ? `,(${policy})(${JSON.stringify(PROTOCOL_EVENT_HOST_ATTRIBUTE)})` : '';
	return `(${capture})(${JSON.stringify(eventNames)}${cancels});`;
}

// Both functions are serialized into the document head: every dependency stays inside its body.
function captureEarlyEvents(eventNames: readonly string[], policy?: EarlyPolicy): void {
	if (document.readyState !== 'loading') return;
	const current = document as Document & {
		__marklessEarlyCapture?: {
			names: Set<string>;
			capture: (event: Event) => void;
			policy?: EarlyPolicy;
		};
	};
	if (!current.__marklessEarlyCapture) {
		const roots = new Set<EarlyEventRoot>();
		const capture = (event: Event) => {
			const target =
				event.target instanceof Element
					? event.target
					: (event.target as Node)?.parentElement;
			const root = target?.closest<EarlyEventRoot>('[data-async-container]');
			if (!root || root.__marklessEarlyEvents === 0) return;
			const again = current.__marklessEarlyCapture!.policy?.(event, target!, root);
			(root.__marklessEarlyEvents ||= []).push((dispatch) => {
				dispatch(event);
				again?.();
			});
			roots.add(root);
		};
		const names = new Set<string>();
		current.__marklessEarlyCapture = { names, capture };
		current.addEventListener(
			'DOMContentLoaded',
			() => {
				for (const name of names) current.removeEventListener(name, capture, true);
				for (const root of roots)
					if (root.__marklessEarlyEvents !== 0) delete root.__marklessEarlyEvents;
				delete current.__marklessEarlyCapture;
			},
			{ once: true },
		);
	}
	const { names, capture } = current.__marklessEarlyCapture;
	current.__marklessEarlyCapture.policy ||= policy;
	for (const name of eventNames) {
		if (names.has(name)) continue;
		names.add(name);
		current.addEventListener(name, capture, true);
	}
}

function createEarlyPolicy(hostAttribute: string): EarlyPolicy {
	// A guard reads values served at the end of the page, so its press is kept from the browser until it can answer.
	const hold = (event: Event) => {
		const { type, target } = event;
		if ((type !== 'submit' && type !== 'click') || event.defaultPrevented) return;
		event.preventDefault();
		let kept = false;
		event.preventDefault = () => {
			kept = true;
		};
		return () => {
			if (kept) return;
			// The repeat leaves the page, so whoever reads this press later must not take it for cancelled.
			Object.defineProperty(event, 'defaultPrevented', { value: false });
			// The handlers have this press already; only the browser's own action is still due.
			const unseen = (again: Event) => again.stopImmediatePropagation();
			addEventListener(type, unseen, true);
			if (type === 'submit')
				HTMLFormElement.prototype.requestSubmit.call(
					target,
					(event as SubmitEvent).submitter,
				);
			else target!.dispatchEvent(new MouseEvent(type, event as MouseEvent));
			removeEventListener(type, unseen, true);
		};
	};
	return (event, target, root) => {
		for (
			let host: Element | null = target;
			host;
			host = host === root ? null : host.parentElement
		)
			for (const entry of host.getAttribute(hostAttribute)?.split(';') ?? []) {
				const [head, policy] = entry.split('!');
				const [name, ref] = head!.split(':');
				if (name !== event.type) continue;
				if (policy?.includes('p')) event.preventDefault();
				else if (/\d/.test(policy!)) return hold(event);
				if (policy || ref) return;
			}
	};
}
