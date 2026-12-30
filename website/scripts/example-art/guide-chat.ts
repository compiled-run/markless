// The group chat of the Cloudflare guide: a bubble for each person, photos of a beach trip, and the paper tags that name what keeps each thing.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-chat.ts
import { ellipse, finish, sheet } from './pages-run-kit.ts';
import { bare, curve, ink, shade, solid } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const thin = (svg: string) => svg.replaceAll('stroke-width:.7', 'stroke-width:.35');
for (const [name, colour, seed] of [['you', '#a9c8fa', 54001], ['ana', '#f6b3cd', 54101], ['ben', '#ffdf85', 54201], ['ai', '#c9b6f2', 54301]] as const) {
	const s = sheet(seed);
	// A bubble is as long as its words, so it stretches.
	save(`guide-chat-${name}`, thin(finish(s, '0 0 70 20', [], solid(s, [[5, 1.8], [64, 1.6], [67.6, 4.6], [67.8, 14.6], [64.4, 17.8], [5.2, 18], [1.8, 14.8], [1.8, 4.8]], colour, 0.75))).replace('<svg ', '<svg preserveAspectRatio="none" '));
}
{
	const s = sheet(54401);
	shade(s, [[5, 59.4], [76, 58.4], [76, 6], [78.4, 8], [78.4, 61.4], [8, 62]]);
	const marks =
		solid(s, [[2.6, 3.4], [75.6, 2.4], [76.2, 58.2], [3.2, 59.2]], '#fbf3df', 0.9) +
		solid(s, [[8, 8.6], [70.4, 8], [70.6, 30], [8.2, 30.4]], '#bfe0f7', 0.5) +
		solid(s, ellipse(56, 18, 6, 5.8, 22), '#ffcf4d', 0.7) +
		solid(s, [[8.2, 28], [24, 27.4], [40, 28.4], [55, 27.4], [70.6, 28], [70.6, 41], [8.4, 41]], '#6ea2f5', 0.6, () => {
			for (const [x, y] of [[15, 32], [33, 35], [51, 31.6]] as const) curve(s, [[x, y], [x + 3, y - 1.4], [x + 6, y], [x + 9, y - 1.4]], 0.5);
		}) +
		solid(s, [[8.4, 41.6], [26, 38.6], [46, 40.4], [70.6, 37.6], [70.8, 52.6], [8.6, 53.2]], '#f3d596', 0.6) +
		solid(s, [[17, 36.6], [21, 29], [29, 26.6], [36.4, 30.4], [39, 37.6], [28, 35.6]], '#e0533f', 0.7, () => {
			ink(s, [[28, 35], [30.6, 49]], 0.9);
			curve(s, [[28.6, 27], [25, 31], [24.6, 35.4]], 0.45);
			curve(s, [[28.6, 27], [32, 31], [33.4, 35.8]], 0.45);
		}) +
		solid(s, [[40, 46.4], [58, 45.2], [59.4, 48.6], [41, 49.8]], '#8ec98a', 0.6);
	save('guide-chat-photo', thin(finish(s, '0 0 80 64', [], marks)));
}
{
	const s = sheet(54601);
	shade(s, [[5, 59.4], [76, 58.4], [76, 6], [78.4, 8], [78.4, 61.4], [8, 62]]);
	const marks =
		solid(s, [[2.6, 3], [75.8, 2.8], [76, 58.6], [3, 58.8]], '#fbf3df', 0.9) +
		solid(s, [[8, 8.2], [70.6, 8.4], [70.6, 53], [8.4, 52.8]], '#f9cfa0', 0.6) +
		solid(s, [[8.2, 37.6], [26, 36.8], [48, 37.8], [70.6, 37], [70.6, 53], [8.4, 52.8]], '#6ea2f5', 0.6, () => {
			for (const [x, y] of [[12, 42], [52, 43], [22, 49], [58, 49]] as const) curve(s, [[x, y], [x + 3, y - 1.4], [x + 6, y], [x + 9, y - 1.4]], 0.5);
		}) +
		solid(s, [[40, 12], [41.6, 36], [23, 36]], '#fbf3df', 0.7) +
		solid(s, [[43.4, 17], [55.6, 35.6], [44.4, 36]], '#e0533f', 0.7) +
		solid(s, [[21, 38.4], [59, 38], [53.6, 45.4], [27, 45.8]], '#b97a4a', 0.8);
	save('guide-chat-photo-boat', thin(finish(s, '0 0 80 64', [], marks)));
}
{
	const s = sheet(54701);
	shade(s, [[5, 59.4], [76, 58.4], [76, 6], [78.4, 8], [78.4, 61.4], [8, 62]]);
	const marks =
		solid(s, [[2.8, 2.8], [75.8, 3.2], [75.8, 58.8], [3, 58.6]], '#fbf3df', 0.9) +
		solid(s, [[8.2, 8.4], [70.6, 8], [70.4, 53], [8.2, 53]], '#bfe5d2', 0.6) +
		solid(s, [[31, 31], [50, 31], [40.8, 51.4]], '#e0a04a', 0.8, () => {
			for (const [a, b] of [[[34.6, 32], [43, 46.4]], [[40, 32], [46, 40.6]], [[46.6, 32], [38.2, 46]], [[41, 32], [35.2, 39.4]]] as const) ink(s, [[...a], [...b]], 0.35);
		}) +
		solid(s, ellipse(34.4, 26.6, 7.2, 6.8, 20), '#f6b3cd', 0.7) +
		solid(s, ellipse(46.6, 26.6, 7.2, 6.8, 20), '#fbf3df', 0.7) +
		solid(s, ellipse(40.6, 18.4, 7.2, 6.8, 20), '#b97a4a', 0.7, () => {
			for (const [x, y] of [[37.6, 16], [42, 14.6], [43.6, 19], [39, 20.4]] as const) curve(s, [[x, y], [x + 1.3, y + 0.5]], 0.6);
		});
	save('guide-chat-photo-ice-cream', thin(finish(s, '0 0 80 64', [], marks)));
}
{
	const s = sheet(54801);
	save('guide-chat-play', thin(finish(s, '0 0 24 24', [], solid(s, ellipse(12, 12, 10, 9.8, 24), '#fbf3df', 0.8) + solid(s, [[9, 7], [17.2, 12], [9.2, 17]], '#e0533f', 0.7))));
}
for (const [name, colour] of [['guide-chat-tag', '#f6a04a'], ['guide-chat-tag-blue', '#7fb2e8']] as const) {
	const s = sheet(54501);
	const tag = solid(s, [[1.6, 7], [7, 1.8], [31, 1.4], [31.4, 12.6], [7, 12.8]], colour, 0.8) + bare(s, () => curve(s, [[5.6, 7.2], [6.4, 6.4], [7.2, 7.2], [6.4, 8], [5.6, 7.2]], 0.5));
	save(name, thin(finish(s, '0 0 33 15', [], tag)));
}
