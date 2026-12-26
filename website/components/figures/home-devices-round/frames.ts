import { ink, kraft, lid, pen, sheet, sleeve, sprite } from './pen.ts';

export function frames() {
	const b = pen(217);
	b.box(3, 7, 54, 35, 4, kraft, 1.7);
	b.box(4, 14, 52, 27, 3, sheet, 1.15);
	for (const x of [9, 14, 19]) b.dot(x, 10.6, 1.25);
	b.line([[25, 11], [51, 11]], 1.3);
	const p = pen(218);
	p.box(18, 2, 24, 44, 5, lid, 1.85);
	p.box(21, 5, 18, 36, 3, sheet, .95);
	p.line([[26, 8], [34, 8]], 2.1);
	p.line([[27, 38], [33, 38]], 1.4);
	const m = pen(219);
	m.shape([[25, 31], [35, 31], [39, 43], [21, 43]], kraft, 1.3);
	m.shade([[25, 31], [35, 31], [39, 42], [22, 42]], ink, 1.55);
	m.box(5, 4, 50, 31, 3, sleeve, 1.6);
	m.box(7, 7, 46, 22, 2, sheet, .9);
	m.dot(30, 32, 1.1);
	return sprite({browser:b.finish(), phone:p.finish(), mac:m.finish()});
}
