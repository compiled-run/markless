// Motion read from what the page really did: a row element that kept its man walks from where it stood, a new element for the newcomer walks in from the door, an element redrawn with another man inks in where it is, and a removed element is shown leaving.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

type Was = { rect: DOMRect; id: string | undefined };

export type Stage = {
	root: HTMLElement | undefined;
	ghosts: HTMLElement | undefined;
	door: HTMLElement | undefined;
	rows: () => HTMLElement[];
	newcomer: string;
};

/** Runs `write`, waits for the DOM inside `root` to change (or a short while, if nothing does) and for the frame after, then animates and calls `done`. */
export function settle(stage: Stage, write: () => void, done: () => void): void {
	const before = new Map(stage.rows().map((row) => [row, { rect: row.getBoundingClientRect(), id: row.dataset.id }] as const));
	let ran = false;
	const finish = () => {
		if (ran) return;
		ran = true;
		watch?.disconnect();
		requestAnimationFrame(() => {
			if (!calm()) {
				for (const row of stage.rows()) arrive(stage, row, before.get(row));
				for (const [row, was] of before) if (!row.isConnected) leave(stage, row, was);
			}
			done();
		});
	};
	const watch = stage.root ? new MutationObserver(finish) : undefined;
	if (stage.root) watch?.observe(stage.root, { childList: true, subtree: true, attributes: true });
	write();
	setTimeout(finish, 400);
}

function doorX(stage: Stage): number | undefined {
	const rect = stage.door?.getBoundingClientRect();
	return rect ? rect.left + rect.width / 2 : undefined;
}

function arrive(stage: Stage, row: HTMLElement, was: Was | undefined): void {
	const now = row.getBoundingClientRect();
	const door = doorX(stage);
	if (!was && row.dataset.id === stage.newcomer && door !== undefined) {
		walk(row, door - (now.left + now.width / 2), 'in');
		return;
	}
	if (!was || was.id !== row.dataset.id) {
		inkIn(row);
		return;
	}
	const dx = was.rect.left - now.left;
	if (Math.abs(dx) >= 1) walk(row, dx, 'none');
}

/** A removed row is copied into the ghost layer where it stood, and walks out of the door if it was the newcomer, or fades out where it stood. */
function leave(stage: Stage, row: HTMLElement, was: Was): void {
	const layer = stage.ghosts?.getBoundingClientRect();
	if (!stage.ghosts || !layer) return;
	const ghost = row.cloneNode(true);
	if (!(ghost instanceof HTMLElement)) return;
	Object.assign(ghost.style, { position: 'absolute', left: `${was.rect.left - layer.left}px`, top: `${was.rect.top - layer.top}px`, width: `${was.rect.width}px`, height: `${was.rect.height}px`, translate: 'none', scale: 'none' });
	stage.ghosts.append(ghost);
	const door = doorX(stage);
	const out = was.id === stage.newcomer && door !== undefined;
	const motion = out
		? ghost.animate(steps(0, door - (was.rect.left + was.rect.width / 2), 'out'), { duration: 640, easing: 'ease-in-out' })
		: ghost.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(100% 0 0 0)' }], { duration: 380, easing: 'ease-in' });
	motion.onfinish = () => ghost.remove();
}

/** A walk from `from` to `to` pixels across, bobbing at each stride; `door` fades him in or out at the door's end. */
function steps(from: number, to: number, door: 'in' | 'out' | 'none'): Keyframe[] {
	const x = (part: number) => `translate(${from + (to - from) * part}px, ${part === 0.25 || part === 0.75 ? '-2.5%' : '0'})`;
	return [
		{ transform: x(0), opacity: door === 'in' ? 0 : 1 },
		{ transform: x(0.25), opacity: 1, offset: 0.25 },
		{ transform: x(0.5), offset: 0.5 },
		{ transform: x(0.75), opacity: 1, offset: 0.75 },
		{ transform: x(1), opacity: door === 'out' ? 0 : 1 },
	];
}

function walk(row: HTMLElement, dx: number, door: 'in' | 'none'): void {
	const time = Math.min(760, 300 + Math.abs(dx) * 1.1);
	row.animate(steps(dx, 0, door), { duration: time, easing: 'ease-in-out' });
}

function inkIn(row: HTMLElement): void {
	row.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 420, easing: 'ease-out' });
}

/** The door swings open on its hinge and shuts again. */
export function swing(leaf: Element | undefined): void {
	if (!leaf || calm()) return;
	leaf.animate([{ scale: '1 1' }, { scale: '0.25 1', offset: 0.35 }, { scale: '0.25 1', offset: 0.65 }, { scale: '1 1' }], { duration: 900, easing: 'ease-in-out' });
}

/** A man let off: the sweat bead flicks off and he lets out his breath. */
export function sigh(face: Element | undefined): void {
	if (!face) return;
	const time = calm() ? 2400 : 1600;
	face.animate(calm() ? [{ opacity: 1 }, { opacity: 1 }] : [{ opacity: 0, translate: '0 -2px' }, { opacity: 1, translate: '0 0', offset: 0.2 }, { opacity: 1, offset: 0.75 }, { opacity: 0, translate: '1px 2px' }], { duration: time, easing: 'ease-out' });
}

/** A plate with nobody under it gives a small no. */
export function shake(plate: Element | undefined): void {
	if (!plate || calm()) return;
	plate.animate([{ translate: '0 0' }, { translate: '-3px 0' }, { translate: '3px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], { duration: 300, easing: 'ease-out' });
}
