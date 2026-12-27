// The logos on a guide's buttons, in their own colours: Nitro's from nitro.build, and the Workers mark (Simple Icons, CC0), which Wrangler's repository wears.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-logos.ts
import { inkPath, SIZE } from '../../components/docs/ink-logos.ts';
import { finish, sheet } from './pages-run-kit.ts';
import { save } from './pages-round3-save.ts';

const BOW = '<defs><linearGradient id="bow"><stop offset=".08" stop-color="#31b2f3"/><stop offset=".5" stop-color="#f27cec"/><stop offset=".95" stop-color="#fd6641"/></linearGradient></defs>';
const LOGOS = {
	nitro: { fill: 'url(#bow)', d: 'M12 .3A11.7 11.7 0 1 1 12 23.7A11.7 11.7 0 1 1 12 .3ZM10.4 4.8H12.6Q13.1 4.9 13 5.5L12.2 9.9Q12.2 10.5 12.8 10.5H15.2Q15.8 10.7 15.6 11.4L11.1 19Q10.8 19.3 10.2 19.2Q9.7 19.1 9.8 18.6L11.1 13.8Q11.1 13.2 10.5 13.1H8.5Q7.9 13 8 12.4L9.8 5.2Q10 4.8 10.4 4.8Z' },
	workers: { fill: '#f6821f', d: 'm8.213.063 8.879 12.136-8.67 11.739h2.476l8.665-11.735-8.89-12.14Zm4.728 0 9.02 11.992-9.018 11.883h2.496L24 12.656v-1.199L15.434.063ZM7.178 2.02.01 11.398l-.01 1.2 7.203 9.644 1.238-1.676-6.396-8.556 6.361-8.313Z' },
};

for (const [name, { fill, d }] of Object.entries(LOGOS)) {
	const s = sheet(1);
	const { tone, hatch, ink } = inkPath(d, name === 'nitro' ? 171 : 178, true);
	const marks = `${name === 'nitro' ? BOW : ''}<path fill="${fill}" fill-rule="evenodd" opacity=".85" d="${tone}"/><path class="h" stroke-width="1.4" opacity=".35" d="${hatch}"/><path class="i" d="${ink}"/>`;
	save(`guide-logo-${name}`, finish(s, `-6 -6 ${SIZE + 12} ${SIZE + 12}`, [], marks));
}
