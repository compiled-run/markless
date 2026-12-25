import ShowcaseMark from './showcase-mark.tsrx';
import type { Stat } from './view.ts';

/** One figure on one line: its ink mark, the number in bold, what it counts, and the day it was measured when `dated`. */
export default function ShowcaseStat({ stat, dated }: { readonly stat: Stat; readonly dated: boolean }) @{
	<span class="stat">
		<ShowcaseMark mark={stat.mark} />
		<span>
			<strong class="figure">
				{stat.figure}
				@if (stat.to) {
					<>
						<span aria-hidden="true"> → </span>
						<span class="sr-only"> before, now </span>
						{stat.to}
					</>
				}
			</strong>
			{' '}
			{stat.label}
			@if (dated) {
				<span class="on">{stat.on}</span>
			}
		</span>
		<style>
			.stat {
				display: grid;
				grid-template-columns: 1.45em minmax(0, 1fr);
				align-items: start;
			}

			.figure {
				color: var(--ink);
				font-weight: 700;
				white-space: nowrap;
			}

			.on {
				display: block;
				color: color-mix(in oklch, var(--ink) 60%, var(--paper));
				font-size: var(--step--1);
			}

			.sr-only {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}
		</style>
	</span>
}
