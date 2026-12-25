// The two reserved pages at a glance: 404.tsrx shows a lost traveler, 500.tsrx a car broken down; resting the pointer on a panel starts a gentle loop that settles back to rest.
import { element } from '@markless/core';
import { play, settle } from './motion.ts';

export default function PagesReserved() @{
	const head = element<HTMLElement>();
	const mark = element<HTMLElement>();
	const steam = element<HTMLElement>();
	const hazard = element<HTMLElement>();
	const mouse = (event: PointerEvent) => event.pointerType === 'mouse' || event.pointerType === 'pen';

	<figure
		class="pages-reserved"
		role="img"
		aria-label="Two drawings. In the first, the file 404.tsrx points to a browser window showing a traveler in a yellow raincoat staring at a map beside a signpost whose arms point every way, with the status 404. In the second, the file 500.tsrx points to a browser window showing a car stopped at the roadside with its hood up, steam rising and a warning triangle behind it, with the status 500."
	>
		<div class="pair">
			<div
				class="half lost"
				onPointerEnter={(event) => {
					play(head, 'head', mouse(event) ? Infinity : 1);
					play(mark, 'mark', mouse(event) ? Infinity : 1);
				}}
				onPointerLeave={(event) => {
					if (!mouse(event)) return;
					settle(head, 'head');
					settle(mark, 'mark');
				}}
			>
				<span class="page">
					<i el={head} class="layer head" />
					<i el={mark} class="layer mark" />
				</span>
				<span class="name">404.tsrx</span>
				<b class="status">404</b>
			</div>
			<div
				class="half broken"
				onPointerEnter={(event) => {
					play(steam, 'steam', mouse(event) ? Infinity : 1);
					play(hazard, 'hazard', mouse(event) ? Infinity : 1);
				}}
				onPointerLeave={(event) => {
					if (!mouse(event)) return;
					settle(steam, 'steam');
					settle(hazard, 'hazard');
				}}
			>
				<span class="page">
					<i el={steam} class="layer steam" />
					<i el={hazard} class="layer hazard" />
				</span>
				<span class="name">500.tsrx</span>
				<b class="status">500</b>
			</div>
		</div>

		<style>
			.pages-reserved {
				margin: var(--space-m) 0;
				padding: 0;
				container-type: inline-size;
				color: var(--ink);
				user-select: none;
				-webkit-user-select: none;
			}

			.pages-reserved .pair {
				--u: calc(100cqw / 364);
				display: flex;
				gap: calc(4 * var(--u));
			}

			@container (width < 560px) {
				.pages-reserved .pair {
					--u: calc(100cqw / 180);
					flex-direction: column;
				}

				.pages-reserved .pair .half {
					flex: none;
				}
			}

			.pages-reserved .half {
				position: relative;
				flex: 1 1 0;
				aspect-ratio: 180 / 84;
				background: 0 0 / 100% 100% no-repeat;
				-webkit-tap-highlight-color: transparent;
			}

			.pages-reserved .lost {
				background-image: url(/examples/ink/pages-reserved-lost.light.svg);
			}

			.pages-reserved .broken {
				background-image: url(/examples/ink/pages-reserved-broken.light.svg);
			}

			html.dark .pages-reserved .lost {
				background-image: url(/examples/ink/pages-reserved-lost.dark.svg);
			}

			html.dark .pages-reserved .broken {
				background-image: url(/examples/ink/pages-reserved-broken.dark.svg);
			}

			.pages-reserved .page {
				position: absolute;
				left: calc(42.3 * var(--u));
				top: calc(13.8 * var(--u));
				width: calc(133.4 * var(--u));
				height: calc(65.9 * var(--u));
				overflow: hidden;
				border-radius: 0 0 calc(3.4 * var(--u)) calc(3.4 * var(--u));
			}

			.pages-reserved .layer {
				position: absolute;
				left: calc(-42.3 * var(--u));
				top: calc(-13.8 * var(--u));
				width: calc(180 * var(--u));
				height: calc(84 * var(--u));
				background: 0 0 / 100% 100% no-repeat;
			}

			.pages-reserved .head {
				background-image: url(/examples/ink/pages-reserved-lost-head.light.svg);
				transform-origin: 51.1% 51.2%;
			}

			.pages-reserved .mark {
				background-image: url(/examples/ink/pages-reserved-lost-mark.light.svg);
			}

			.pages-reserved .steam {
				background-image: url(/examples/ink/pages-reserved-broken-steam.light.svg);
			}

			.pages-reserved .hazard {
				opacity: 0;
				background-image: url(/examples/ink/pages-reserved-broken-hazard.light.svg);
			}

			.pages-reserved .name {
				position: absolute;
				left: calc(16 * var(--u));
				top: calc(48 * var(--u));
				transform: translateX(-50%);
				font-family: var(--font-mono);
				font-size: max(calc(5.6 * var(--u)), 11px);
				font-weight: 600;
				line-height: 1.2;
				white-space: nowrap;
			}

			.pages-reserved .status {
				position: absolute;
				z-index: 1;
				right: calc(6 * var(--u));
				bottom: calc(5.5 * var(--u));
				padding: 0 calc(2.4 * var(--u));
				border: max(calc(0.7 * var(--u)), 1.5px) solid var(--on-accent);
				border-radius: calc(2 * var(--u));
				background: var(--cream);
				color: var(--on-accent);
				font-family: var(--font-mono);
				font-size: max(calc(8 * var(--u)), 14px);
				font-weight: 800;
				line-height: 1.3;
			}
		</style>
	</figure>
}
