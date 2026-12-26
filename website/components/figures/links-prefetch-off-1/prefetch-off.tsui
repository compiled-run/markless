// A link that loads early and one that waits, as the caddie up close; resting the pointer on a panel starts a gentle loop that settles back to rest.
import { element } from '@markless/core';
import { play, settle } from './motion.ts';

export default function LinksPrefetchOff1() @{
	const arm = element<HTMLElement>();
	const glint = element<HTMLElement>();
	const brows = element<HTMLElement>();
	const lock = element<HTMLElement>();
	const mouse = (event: PointerEvent) => event.pointerType === 'mouse' || event.pointerType === 'pen';

	<figure
		class="links-prefetch-off-1"
		role="img"
		aria-label="Two drawings of a golf caddie. In the first, labeled Link, on a bright morning he grins and already holds a club out, grip first. In the second, labeled prefetch false, at dusk he stands with his arms folded and his eyebrows raised beside a bag that is zipped shut and padlocked."
	>
		<div class="pair">
			<div
				class="half ready"
				onPointerEnter={(event) => {
					play(arm, 'arm', mouse(event) ? Infinity : 1);
					play(glint, 'glint', mouse(event) ? Infinity : 1);
				}}
				onPointerLeave={(event) => {
					if (!mouse(event)) return;
					settle(arm, 'arm');
					settle(glint, 'glint');
				}}
			>
				<span class="page">
					<i el={arm} class="layer arm" />
					<i el={glint} class="layer glint" />
				</span>
				<code class="name">{'<Link>'}</code>
			</div>
			<div
				class="half asked"
				onPointerEnter={(event) => {
					play(brows, 'brows', mouse(event) ? Infinity : 1);
					play(lock, 'lock', mouse(event) ? Infinity : 1);
				}}
				onPointerLeave={(event) => {
					if (!mouse(event)) return;
					settle(brows, 'brows');
					settle(lock, 'lock');
				}}
			>
				<span class="page">
					<i el={brows} class="layer brows" />
					<i el={lock} class="layer lock" />
				</span>
				<code class="name">
					prefetch=
					<br />
					{'{false}'}
				</code>
			</div>
		</div>

		<style>
			.links-prefetch-off-1 {
				margin: var(--space-m) 0;
				padding: 0;
				container-type: inline-size;
				color: var(--ink);
				user-select: none;
				-webkit-user-select: none;
			}

			.links-prefetch-off-1 .pair {
				--u: calc(100cqw / 412);
				display: flex;
				gap: calc(4 * var(--u));
			}

			@container (width < 560px) {
				.links-prefetch-off-1 .pair {
					--u: calc(100cqw / 204);
					flex-direction: column;
				}

				.links-prefetch-off-1 .pair .half {
					flex: none;
				}
			}

			.links-prefetch-off-1 .half {
				position: relative;
				flex: 1 1 0;
				aspect-ratio: 204 / 84;
				background: 0 0 / 100% 100% no-repeat;
				-webkit-tap-highlight-color: transparent;
			}

			.links-prefetch-off-1 .ready {
				background-image: url(/examples/ink/links-prefetch-off-1-ready.light.svg);
			}

			.links-prefetch-off-1 .asked {
				background-image: url(/examples/ink/links-prefetch-off-1-asked.light.svg);
			}

			html.dark .links-prefetch-off-1 .ready {
				background-image: url(/examples/ink/links-prefetch-off-1-ready.dark.svg);
			}

			html.dark .links-prefetch-off-1 .asked {
				background-image: url(/examples/ink/links-prefetch-off-1-asked.dark.svg);
			}

			.links-prefetch-off-1 .page {
				position: absolute;
				left: calc(65.5 * var(--u));
				top: calc(13 * var(--u));
				width: calc(135 * var(--u));
				height: calc(67.5 * var(--u));
				overflow: hidden;
				border-radius: 0 0 calc(4 * var(--u)) calc(4 * var(--u));
			}

			.links-prefetch-off-1 .layer {
				position: absolute;
				left: calc(-65.5 * var(--u));
				top: calc(-13 * var(--u));
				width: calc(204 * var(--u));
				height: calc(84 * var(--u));
				background: 0 0 / 100% 100% no-repeat;
			}

			.links-prefetch-off-1 .arm {
				background-image: url(/examples/ink/links-prefetch-off-1-ready-arm.light.svg);
				transform-origin: 68.9% 52%;
			}

			.links-prefetch-off-1 .glint {
				opacity: 0;
				background-image: url(/examples/ink/links-prefetch-off-1-ready-glint.light.svg);
			}

			.links-prefetch-off-1 .brows {
				background-image: url(/examples/ink/links-prefetch-off-1-asked-brows.light.svg);
			}

			.links-prefetch-off-1 .lock {
				background-image: url(/examples/ink/links-prefetch-off-1-asked-lock.light.svg);
				transform-origin: 80.2% 59%;
			}

			.links-prefetch-off-1 .name {
				position: absolute;
				right: calc(154 * var(--u));
				top: calc(42 * var(--u));
				transform: translateY(-50%);
				padding: 0;
				background: none;
				color: inherit;
				font-family: var(--font-mono);
				font-size: max(calc(5.2 * var(--u)), 10px);
				font-weight: 600;
				line-height: 1.25;
				text-align: right;
				white-space: nowrap;
			}
		</style>
	</figure>
}
