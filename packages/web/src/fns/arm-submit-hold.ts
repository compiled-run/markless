import { CONTAINER_HANDLING_PROPERTY, type HandlingRoot } from '../event-current-target.ts';
import type { ResumeArmRegistration } from '../resume-types.ts';

// Installed by the app module of a page that renders a submit record, never by the runtime every page loads.
type RegisteringNode = Node & HandlingRoot & { readonly __marklessArmRegistering?: ReadonlySet<ResumeArmRegistration> };

let installed = false;
let resending: HTMLFormElement | undefined;

function registeringRoot(target: Node): { root: RegisteringNode; waits: ResumeArmRegistration[] } | undefined {
	for (let node: Node | null = target; node; node = node.parentNode) {
		const root = node as RegisteringNode;
		const waits = [...(root.__marklessArmRegistering ?? [])].filter((entry) => entry.holds(target));
		if (waits.length) return { root, waits };
	}
	return undefined;
}

// The browser submits once this dispatch returns, before a handler the runtime forwards to can cancel it.
function holdWhileWiring(event: Event): void {
	const form = event.target as HTMLFormElement;
	if (form === resending) return event.stopImmediatePropagation();
	const registering = event.defaultPrevented || form.tagName !== 'FORM' ? undefined : registeringRoot(form);
	if (!registering) return;
	const cancel = event.preventDefault.bind(event);
	let cancelled = false;
	cancel();
	Object.defineProperty(event, 'preventDefault', { value: () => ((cancelled = true), cancel()) });
	// The runtime settles this when the press's handlers have run; the startup script may file its own first.
	const handling = (registering.root[CONTAINER_HANDLING_PROPERTY] ??= new Map());
	let settle!: () => void;
	const handled = new Promise<void>((resolve) => (settle = () => (resolve(), handling.delete(event))));
	handling.set(event, [handled, settle]);
	const submitter = (event as SubmitEvent).submitter;
	void (async () => {
		for (let at = registering.waits; at.length; at = registeringRoot(form)?.waits ?? [])
			await Promise.all(at.map((entry) => entry.settled));
		await handling.get(event)?.[0];
		if (cancelled || !form.isConnected) return;
		resending = form;
		try {
			HTMLFormElement.prototype.requestSubmit.call(form, (submitter as HTMLButtonElement | null)?.form === form ? submitter : null);
		} finally {
			resending = undefined;
		}
	})();
}

/** Holds a submit pressed inside an arm whose records are still registering until its handlers have run, then lets the browser send it unless one cancelled it. */
export function installMarklessArmSubmitHold(): void {
	if (installed) return;
	installed = true;
	addEventListener('submit', holdWhileWiring, true);
}
