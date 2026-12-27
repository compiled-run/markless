// The thread composer for the Lists page: the grip on each draft and the line that joins the avatars.
import { dot, draw, sheet, svg, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';

// Two columns of three dots, the handle a draft is dragged by.
function grip(): string {
	const s = sheet(7301);
	for (const x of [15, 25]) for (const y of [11, 20, 29]) dot(s, x, y, 2.3);
	return svg(s, '0 0 40 40');
}

// A tall, slightly wavering stroke, stretched down from one avatar to the next.
function line(): string {
	const s = sheet(7311);
	draw(s, Array.from({ length: 25 }, (_, i): P => [3 + Math.sin(i * 1.3) * 0.15, i * 10]), 1.5);
	return svg(s, '0 0 6 240').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

write('ls-timeline-3-grip', grip());
write('ls-timeline-3-line', line());
