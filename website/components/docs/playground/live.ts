// A <Code> block's opt-in extras: marks over the text an update rewrites, and the self-ticking "Try this" steps.
import { type Rewrite, markBox, rewroteTogether, rewrittenNodes, showsText, sourceHas } from './checklist.ts';

const MARK_MS = 650;
const OBSERVED: MutationObserverInit = {
	subtree: true,
	childList: true,
	characterData: true,
	characterDataOldValue: true,
	attributes: true,
	attributeOldValue: true,
};
const booted = new WeakSet<HTMLElement>();

/** Starts the extras for one block; the session must already have put its result frame in. */
export function bootLive(box: HTMLElement): void {
	if (booted.has(box)) return;
	booted.add(box);
	const layer = box.querySelector<HTMLElement>('[data-code-updates]');
	const mark = layer?.querySelector<HTMLElement>('[data-code-update-mark]');
	const steps = [...box.querySelectorAll<HTMLElement>('[data-code-step]')];
	const said = box.querySelector<HTMLElement>('[data-code-step-said]');

	// A step ticked by restored code before the reader does anything is marked quiet, so it ticks without a sound.
	let acted = false;
	const act = () => (acted = true);
	for (const type of ['pointerdown', 'keydown', 'input']) box.addEventListener(type, act, true);

	function tick(step: HTMLElement, heard = acted): void {
		if (step.hasAttribute('data-done')) return;
		step.setAttribute('data-done', heard ? '' : 'quiet');
		const state = step.querySelector('[data-step-state]');
		if (state) state.textContent = 'Done: ';
		if (said) said.textContent = `Done: ${step.querySelector('[data-step-label]')?.textContent ?? ''}`;
	}

	function checkSource(): void {
		const source = [...box.querySelectorAll<HTMLTextAreaElement>('[data-code-input]')]
			.map((input) => input.value)
			.join('\n');
		for (const step of steps) {
			const code = step.dataset.stepSource;
			if (code && sourceHas(source, code)) tick(step);
		}
	}

	function checkFails(): void {
		const problems = box.querySelector<HTMLElement>('[data-code-problems]');
		if (!problems || problems.hidden) return;
		const text = problems.textContent ?? '';
		for (const step of steps) {
			const code = step.dataset.stepFails;
			if (code && text.includes(code)) tick(step);
		}
	}

	function checkShows(root: Element, heard?: boolean): void {
		const texts = [...root.querySelectorAll('*')].map((element) => element.textContent ?? '');
		for (const step of steps) {
			const wanted = step.dataset.stepShows;
			if (wanted && showsText(texts, wanted)) tick(step, heard);
		}
	}

	const pressed = new Map<HTMLElement, number>();
	function countPress(event: Event): void {
		const key = event.type === 'keydown' ? (event as KeyboardEvent).key : undefined;
		if (key !== undefined && key !== 'Enter' && key !== ' ') return;
		pressedButton((event.target as Element | null)?.closest?.('button')?.textContent?.trim());
	}
	function pressedButton(text: string | undefined): void {
		for (const step of steps) {
			if (!text || step.dataset.stepPresses !== text) continue;
			const count = (pressed.get(step) ?? 0) + 1;
			pressed.set(step, count);
			if (count >= Number(step.dataset.stepTimes ?? 1)) tick(step, true);
		}
	}

	function flash({ node, span }: Rewrite, origin: DOMRect | undefined): void {
		if (!layer || !mark) return;
		let rects: DOMRect[];
		if (node.nodeType === Node.TEXT_NODE) {
			const range = node.ownerDocument!.createRange();
			range.selectNodeContents(node);
			if (span) {
				range.setStart(node, span[0]);
				range.setEnd(node, span[1]);
			}
			rects = [...range.getClientRects()];
		} else rects = [(node as Element).getBoundingClientRect()];
		const ring = node.nodeType === Node.TEXT_NODE ? undefined : getComputedStyle(node as Element).borderRadius;
		const from = layer.getBoundingClientRect();
		for (const rect of rects) {
			const box = markBox(rect, origin ?? { left: 0, top: 0 }, from);
			if (!box) continue;
			const copy = mark.cloneNode() as HTMLElement;
			copy.removeAttribute('data-code-update-mark');
			copy.hidden = false;
			if (ring !== undefined) {
				copy.setAttribute('data-ring', '');
				copy.style.borderRadius = ring;
			}
			Object.assign(copy.style, {
				left: `${box.left}px`,
				top: `${box.top}px`,
				width: `${box.width}px`,
				height: `${box.height}px`,
			});
			layer.append(copy);
			setTimeout(() => copy.remove(), MARK_MS);
		}
	}

	/** `heard` is set for the starter's render on the page, which only the reader's presses change. */
	function watch(root: Element, origin: () => DOMRect | undefined, heard?: boolean): void {
		new MutationObserver((records) => {
			const rewritten = rewrittenNodes(records);
			if (layer) for (const rewrite of rewritten) flash(rewrite, origin());
			const texts = rewritten
				.filter(({ node }) => node.nodeType === Node.TEXT_NODE)
				.map(({ node, span }) => (node.nodeValue ?? '').slice(span?.[0] ?? 0, span?.[1]));
			for (const step of steps) {
				const count = Number(step.dataset.stepRewrites);
				if (count > 0 && rewroteTogether(texts, count)) tick(step, heard);
			}
			checkShows(root, heard);
			checkSource();
		}).observe(root, OBSERVED);
		// The press that started the block landed before this watch began.
		checkShows(root, heard);
	}

	const stage = box.querySelector('[data-code-stage]');
	if (stage) watch(stage, () => undefined, true);
	for (const type of ['pointerdown', 'keydown']) stage?.addEventListener(type, countPress, true);
	box.setAttribute('data-code-watching', '');
	for (const text of (box.dataset.codeEarlyPresses ?? '').split('\n')) pressedButton(text || undefined);
	delete box.dataset.codeEarlyPresses;
	const frame = box.querySelector<HTMLIFrameElement>('iframe.code-frame');
	if (frame) {
		// The frame is same-origin, so its result is watched from here; its offset maps rects into this page.
		const origin = () => {
			const rect = frame.getBoundingClientRect();
			return new DOMRect(rect.left + frame.clientLeft, rect.top + frame.clientTop);
		};
		const attach = () => {
			const root = frame.contentDocument?.querySelector('[data-code-frame]');
			for (const type of ['pointerdown', 'keydown']) frame.contentDocument?.addEventListener(type, act, true);
			for (const type of ['pointerdown', 'keydown']) frame.contentDocument?.addEventListener(type, countPress, true);
			if (root) watch(root, origin);
		};
		if (frame.contentDocument?.querySelector('[data-code-frame]')) attach();
		else frame.addEventListener('load', attach, { once: true });
	}
	box.addEventListener('input', checkSource);
	const problems = box.querySelector('[data-code-problems]');
	if (problems) new MutationObserver(checkFails).observe(problems, { childList: true, subtree: true, attributes: true });
	checkFails();
	checkSource();
}
