/**
 * What a form control read like when the dispatch that is about to commit began.
 *
 * A dispatch is asynchronous, so a person typing fast lands more keystrokes
 * between the handler reading the field and the graph flush writing a bound
 * `value` back onto it. Those keystrokes are text the handler never saw: writing
 * the handler's answer over them rewinds the field and silently swallows what
 * was typed, and the events still queued behind it then read the rewound text.
 * The write is held instead, and the dispatch for the keystroke that moved the
 * control writes the settled answer.
 */

const EDITED_PROPERTIES = ['value', 'checked'] as const;

type ControlLike = Record<string, unknown>;

const EDITABLE_TAG = /^(?:input|textarea|select)$/i;

// One note per dispatch still running on the control, oldest first.
type Note = { readonly event: object | undefined; readonly at: Map<string, unknown> };
const noted = new WeakMap<ControlLike, Note[]>();

/** Filled by the code of handlers that read their field, as only their writes can answer text changed since. */
export const fieldWrites: {
	/**
	 * Whether painting `name` on `target` lands, given the events still `running` on it: true when it answers none of
	 * its events, false when it answers one from before a later edit, undefined when the notes here decide.
	 */
	land?: (target: object, name: string, running: ReadonlyArray<object | undefined>) => boolean | undefined;
} = {};

export function marklessEditableControl(target: unknown): ControlLike | undefined {
	if (!target || typeof target !== 'object') return undefined;
	const element = target as ControlLike & {
		readonly tagName?: unknown;
		readonly isContentEditable?: unknown;
	};
	return element.isContentEditable === true ||
		(typeof element.tagName === 'string' && EDITABLE_TAG.test(element.tagName))
		? element
		: undefined;
}

/**
 * Remember what this dispatch's own control read like before its handlers run,
 * and hand back the release its commit closes with.
 */
export function marklessNoteControlEdits(target: unknown, event?: object): () => void {
	const element = marklessEditableControl(target);
	if (!element) return noRelease;
	let properties: Map<string, unknown> | undefined;
	for (const name of EDITED_PROPERTIES) {
		const live = element[name];
		if (typeof live !== 'string' && typeof live !== 'boolean') continue;
		(properties ??= new Map()).set(name, live);
	}
	if (!properties) return noRelease;
	const notes = noted.get(element) ?? [];
	const note = { event, at: properties };
	notes.push(note);
	noted.set(element, notes);
	return () => {
		notes.splice(notes.indexOf(note) >>> 0, 1);
		if (!notes.length) noted.delete(element);
	};
}

function noRelease(): void {}

// Edit events no handler has read yet, per control: a write that changes the control would rewind their text, so it is held.
const arrived = new WeakMap<object, ControlLike>();
const unread = new WeakMap<ControlLike, Set<object>>();
// What each control last took from a flush, which tells a person's edit from an event that replays nothing.
const written = new WeakMap<ControlLike, Map<string, unknown>>();

export function marklessNoteArrivingControlEdits(event: {
	readonly type?: string;
	readonly target?: unknown;
}): () => void {
	const element = /^(?:input|change)$/.test(event.type ?? '') && marklessEditableControl(event.target);
	if (!element || !edited(element)) return noRelease;
	arrived.set(event, element);
	unread.set(element, (unread.get(element) ?? new Set()).add(event));
	return () => marklessControlEditsRead(event);
}

export function marklessControlEditsRead(event: object): void {
	const element = arrived.get(event);
	const events = element && unread.get(element);
	if (events?.delete(event) && !events.size) unread.delete(element!);
}

function edited(element: ControlLike): boolean {
	const last = written.get(element);
	return EDITED_PROPERTIES.some((name) => {
		const live = element[name];
		const settled = last?.has(name)
			? last.get(name)
			: element[name === 'value' ? 'defaultValue' : 'defaultChecked'];
		return (typeof live === 'string' || typeof live === 'boolean') && live !== settled;
	});
}

/** Paints `value` on a property, unless it answers text the person has changed since; `graphNodeId` names what it paints. */
export function marklessPaintProperty(target: unknown, name: string, value: unknown, graphNodeId?: string): void {
	if (marklessControlWriteHeld(target, name, value, graphNodeId)) return;
	const control = target as ControlLike;
	control[name] = value;
	// A second write in the same commit is judged against what this one left, which may keep later typing.
	const newest = noted.get(control)?.at(-1)?.at;
	if (newest?.has(name)) newest.set(name, control[name]);
}

/**
 * Whether writing `name` would discard edits made since the handlers ran.
 *
 * A write that matches the newest dispatch's note is the ordinary case.
 * One that changes the control while an earlier dispatch runs may answer older text,
 * unless the code of this field's handlers knows whose it is.
 */
export function marklessControlWriteHeld(
	target: unknown,
	name: string,
	value: unknown,
	graphNodeId?: string,
): boolean {
	if (savedEdits.hold?.(target as object, name, graphNodeId)) return true;
	if (heldForUnread(target as ControlLike, name, value)) return true;
	const notes = noted.get(target as ControlLike);
	const lands = fieldWrites.land?.(target as object, name, notes?.map((note) => note.event) ?? []);
	if (lands !== undefined) return !lands;
	const newest = notes?.at(-1)?.at;
	if (!newest?.has(name)) return false;
	const live = (target as ControlLike)[name];
	return (
		live !== newest.get(name) ||
		(value !== live && notes!.some(({ at }) => at.has(name) && at.get(name) !== live))
	);
}

/** Filled by the async-value code, as only an async value loads again after a save; `fields` are those changed since one was sent. */
export const savedEdits: {
	fields?: Set<EventTarget>;
	start?: () => void;
	/** Ends the noting once what `landed` names is painted, if `idle` still says nothing is on its way. */
	release?: (landed: Promise<void> | undefined, idle: () => boolean) => void;
	/** Whether painting the value `graphNodeId` names is a reload's own write to a changed field. */
	hold?: (target: object, name: string, graphNodeId: string | undefined) => boolean;
	/** Before a range is rebuilt: the call that hands the changes in it on to what takes its place. */
	leaving?: (outgoing: Iterable<unknown>) => ((incoming: Iterable<unknown>) => void) | undefined;
} = {};

function heldForUnread(target: ControlLike, name: string, value: unknown): boolean {
	if (unread.get(target)?.size && target[name] !== value) return true;
	if ((EDITED_PROPERTIES as ReadonlyArray<string>).includes(name))
		(written.get(target) ?? written.set(target, new Map()).get(target)!).set(name, value);
	return false;
}
