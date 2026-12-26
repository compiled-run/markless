// Only blocks whose frame takes over from an inert starter link this: their first press or drag is held, then replayed in the frame (code/first-gesture.ts).
(() => {
	const TAKES_OVER = '[data-code-address], [data-code-payload]';
	const takesOver = (target) => {
		const block = target.closest?.('.code-block');
		return block?.querySelector(TAKES_OVER) ? block : undefined;
	};
	// An inert starter takes no press, so pointing at it boots its frame before the press.
	addEventListener('pointerover', (event) => {
		const block = event.pointerType !== 'touch' && takesOver(event.target);
		if (!block || block.dataset.codeHovered !== undefined) return;
		block.dataset.codeHovered = '';
		block.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
	}, { passive: true });

	const FOLLOWS = ['pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'contextmenu'];
	const held = new WeakMap();
	let holding;
	const stageOf = (block) => block.querySelector('[data-code-stage]');
	const inside = (event, at) => event.clientX >= at.left && event.clientX < at.right && event.clientY >= at.top && event.clientY < at.bottom;
	// A replayer called with no event knows the gesture is over.
	const end = (gesture) => {
		gesture.done = true;
		gesture.take?.();
		gesture.take = undefined;
		if (holding !== gesture) return;
		holding = undefined;
		for (const type of FOLLOWS) removeEventListener(type, follow, true);
	};
	const keep = (gesture, event) => {
		if (gesture.take) return gesture.take(event);
		const at = stageOf(gesture.block)?.getBoundingClientRect();
		if (at) gesture.events.push([event, at.left, at.top]);
	};
	function follow(event) {
		const gesture = holding;
		if (!gesture || (event.type.startsWith('pointer') && event.pointerId !== gesture.pointer)) return;
		// A pointer move after the release belongs to no gesture (a tap's mouse events still follow); a cancel was a scroll, not a press.
		if (gesture.up && event.type === 'pointermove') return end(gesture);
		if (event.type === 'pointerup') gesture.up = true;
		if (event.type === 'pointercancel') gesture.cancelled = !gesture.take;
		if (event.type === 'click' && !gesture.take && gesture.toggle) {
			const button = gesture.toggle;
			if (!inside(event, button.getBoundingClientRect())) return end(gesture);
			button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
		}
		keep(gesture, event);
		if (event.type === 'pointercancel' || event.type === 'click') end(gesture);
	}
	addEventListener('pointerdown', (event) => {
		if (holding) end(holding);
		const block = takesOver(event.target);
		const queue = held.get(block);
		const stage = block && queue !== null && stageOf(block);
		const at = stage && stage.getBoundingClientRect();
		if (!at || !inside(event, at)) return;
		const gesture = (holding = { block, pointer: event.pointerId, events: [] });
		// Hit-test only, so the press sounds now while the result pane keeps the native click.
		if (stage.inert) {
			stage.inert = false;
			try {
				const target = document.elementFromPoint(event.clientX, event.clientY);
				gesture.toggle = target?.closest('[data-code-toggles] button:enabled[aria-pressed]');
				if (document.__soundPresses) event.starterTarget = target;
			} finally {
				stage.inert = true;
			}
		}
		if (queue) queue.push(gesture);
		else held.set(block, [gesture]);
		block.toggleAttribute('data-code-held', true);
		gesture.events.push([event, at.left, at.top]);
		for (const type of FOLLOWS) addEventListener(type, follow, true);
	}, true);
	// The session hands over a replayer once its frame has taken over, or null when the frame did not build.
	addEventListener('codetakeover', (event) => {
		const block = event.target;
		const queue = held.get(block);
		held.set(block, null);
		block.removeAttribute('data-code-held');
		for (const gesture of queue ?? []) {
			if (!event.detail || gesture.cancelled) {
				end(gesture);
				continue;
			}
			for (const [early, left, top] of gesture.events) event.detail(early, left, top);
			if (gesture.done) event.detail();
			else gesture.take = event.detail;
		}
	});
})();
