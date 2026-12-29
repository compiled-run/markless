type Rest = [event: PointerEvent, path: EventTarget[]];

/** The late capture function as authored; a build serves it minified. */
export function authoredLateCaptureSource(): string {
	return keepGesture.toString();
}

/** An event record as far as it says which element listens for what: a row's element is named by its place. */
export type GestureEvent = {
	readonly eventName: string;
	readonly hostNodeId?: string;
	readonly hostPath?: unknown;
	readonly arm?: unknown;
};

/**
 * The call a served page appends after its boot, only when it has a drag: a press, and one element that hears both the
 * moves and the release, as an element that captures the pointer must. A press waits for its handler's code, and a quick
 * drag is over by then: capturing a lifted pointer does nothing for a mouse and throws for a finger, and what happened
 * outside the pressed element reached nobody. This gives it to the element that asks for the capture. A press that
 * slides off and asks for nothing still gets no release.
 */
export function createInlineLateCaptureSource(
	events: ReadonlyArray<GestureEvent>,
	lateCapture = authoredLateCaptureSource(),
): string {
	const hosts = (...names: string[]) =>
		new Set(
			events
				.filter((event) => names.includes(event.eventName))
				.map((event) => event.hostNodeId ?? JSON.stringify([event.hostPath, event.arm])),
		);
	const released = hosts('pointerup', 'pointercancel');
	return hosts('pointerdown').size > 0 && [...hosts('pointermove')].some((host) => released.has(host))
		? `;(${lateCapture})();`
		: '';
}

// Serialized into the page, so it may name nothing outside itself.
function keepGesture(): void {
	const page = globalThis as typeof globalThis & { __mLate?: true };
	if (page.__mLate) return;
	page.__mLate = true;
	const element = Element.prototype;
	let pressed: number | undefined;
	let lifted: PointerEvent | undefined;
	let rest: Rest[] = [];
	// Where the browser itself reported the end of a capture, as it does for a finger.
	let told: EventTarget[] = [];
	const { setPointerCapture, releasePointerCapture } = element;
	addEventListener(
		'pointerdown',
		(event) => {
			// A second finger does not end what the first one began.
			if (pressed !== undefined && !lifted && !event.isPrimary) return;
			pressed = event.pointerId;
			lifted = undefined;
			rest = [];
			told = [];
		},
		true,
	);
	const keep = (event: PointerEvent) => {
		if (!event.isTrusted || event.pointerId !== pressed) return;
		if (event.type === 'lostpointercapture') told = event.composedPath();
		if (lifted || event.type === 'lostpointercapture') return;
		if (event.type !== 'pointermove') lifted = event;
		rest.push([event, event.composedPath()]);
	};
	for (const name of ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const)
		addEventListener(name, keep, true);
	element.setPointerCapture = function (id) {
		// While the pointer is down the browser captures it, and its next move says where it is.
		if (id !== pressed || !lifted) return setPointerCapture.call(this, id);
		const missed = rest;
		rest = [];
		const send = (event: PointerEvent, type = event.type) => {
			const copy = new PointerEvent(type, event);
			// A throw is measured by when the pointer moved, not by when the code came.
			Object.defineProperty(copy, 'timeStamp', { value: event.timeStamp });
			this.dispatchEvent(copy);
		};
		// What reached the element is on its way to its handlers already; only what followed is still missing.
		let after: PointerEvent[] = [];
		for (const [event, path] of missed) {
			if (path.includes(this)) after = [];
			else after.push(event);
		}
		for (const event of after) send(event);
		if (missed.length && !told.includes(this)) send(lifted, 'lostpointercapture');
	};
	element.releasePointerCapture = function (id) {
		if (id !== pressed || !lifted) releasePointerCapture.call(this, id);
	};
}
