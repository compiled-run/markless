import { type DispatchSpan, submitRecord } from '../event-current-target.ts';

type SubmitContext = { readonly event?: unknown; readonly userActionToken?: DispatchSpan };
type Sending = { readonly event: unknown; readonly sent: string };

/** What an async handler is still sending, by the button or form that was pressed. */
const sending = new WeakMap<object, Sending>();

/** Runs an async submit handler, unless it repeats a submission still running: a press made before the hold's code arrived is not cancelled there. */
export function marklessSubmitOnce<Context extends SubmitContext, Result>(
	context: Context,
	run: (context: Context) => Result,
): Result | undefined {
	const event = context.event as SubmitEvent;
	const form = event.target as HTMLFormElement;
	const by = event.submitter ?? form;
	const sent = submitRecord(form);
	const earlier = sending.get(by);
	if (earlier?.sent === sent && earlier.event !== event) return;
	const result = run(context);
	if (typeof (result as PromiseLike<unknown> | undefined)?.then !== 'function') return result;
	const mine = { event, sent };
	sending.set(by, mine);
	const done = () => {
		if (sending.get(by) === mine) sending.delete(by);
	};
	// The save's own reload still belongs to the submission; the dispatcher reports a rejection.
	void Promise.allSettled([result]).then(() => context.userActionToken?.refreshed).then(done, done);
	return result;
}
