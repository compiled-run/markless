// Timeline take 4 for the Lists page: the dismiss cross in a post's corner and the "all caught up" tick.
import { arc, dab, draw, sheet, write } from './kit.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { GREEN, finish, onAccent } from './computed-chain-kit.ts';

// Two frames of 40 x 40: the cross, then a green disc with a tick on it.
function marks(): string {
	const s = sheet(7401);
	draw(s, [[13, 13], [20, 20.4], [27, 27.4]], 1.7);
	draw(s, [[27.2, 12.8], [20.2, 19.8], [12.8, 27.2]], 1.7);

	const disc = ellipse(60, 20, 16, 15.5, 30);
	dab(s, disc, GREEN);
	const tick = onAccent(s, () => {
		draw(s, [[52, 20.5], [57.5, 26], [69, 13]], 2);
		draw(s, arc(60, 20, 16.5, 16, 200, 560, 30), 1.4);
	});
	return finish(s, '0 0 80 40', [], tick);
}

write('ls-timeline-4-marks', marks());
