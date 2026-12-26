// What a build looks like, read from where things really sit: each rule leaves its source sheet and lands in the built sheet, its added class washes in, then the cards ink in.
import type { File } from './model.ts';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOVE = 200;

/** The parts the build moves, found by the figure from its element handles. */
export type Parts = {
	readonly from: (file: File) => SVGGraphicsElement | undefined;
	readonly to: (file: File) => SVGGraphicsElement | undefined;
	readonly after: readonly Element[];
	readonly sketches: readonly Element[];
	readonly printed: Element | undefined;
};

const unit = (svg: SVGSVGElement | null) => {
	const box = svg?.viewBox.baseVal;
	return svg && box && box.width > 0 ? svg.getBoundingClientRect().width / box.width : 0;
};

/** Flies `to` from where `from` sits on screen, at the source sheet's size, back to its own place; `to` scales about its top left corner. */
function fly(from: SVGGraphicsElement, to: SVGGraphicsElement, delay: number): void {
	const scale = unit(to.ownerSVGElement);
	const size = unit(from.ownerSVGElement);
	if (scale === 0 || size === 0) return;
	const a = from.getBoundingClientRect();
	const b = to.getBoundingClientRect();
	const dx = (a.left - b.left) / scale;
	const dy = (a.top - b.top) / scale;
	to.animate(
		[
			{ transform: `translate(${dx}px, ${dy}px) scale(${size / scale})`, opacity: 0.35 },
			{ transform: 'translate(0, 0) scale(1)', opacity: 1 },
		],
		{ duration: MOVE, delay, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' },
	);
}

export function build(parts: Parts, order: readonly File[]): void {
	if (calm()) return;
	parts.printed?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 90, fill: 'backwards' });
	order.forEach((file, k) => {
		const from = parts.from(file);
		const to = parts.to(file);
		if (from && to) fly(from, to, 60 + k * 70);
	});
	for (const sketch of parts.sketches) sketch.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: MOVE + 120, fill: 'backwards' });
	parts.after.forEach((part, k) => {
		part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: MOVE + 120 + k * 40, easing: 'ease-out', fill: 'backwards' });
	});
}
