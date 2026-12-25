import { state } from '@markless/core';
import { elapsed } from '../lib/git-rules.ts';

// Time since `since`, changing as each second fills.
export default function Elapsed({ since }: { readonly since: number }) @{
	let now = state(Date.now());

	<span
		aria-live="off"
		attach={() => {
			let timer = 0;
			const tick = () => {
				now = Date.now();
				timer = window.setTimeout(tick, 1000 - (Math.max(0, now - since) % 1000));
			};
			tick();
			return () => clearTimeout(timer);
		}}
		class="shrink-0 tabular-nums"
	>{elapsed(since, now)}</span>
}
