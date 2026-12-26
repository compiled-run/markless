import { computed } from '@markless/core';
import { pepper } from '@fold/pepper';

const SNEEZE_AT = 5;
const ink = (name: string) => '/examples/ink/shared-fold-' + name + '.svg';

export default function Elephant() @{
	const sneezes = computed(() => Math.floor(pepper.pinches / SNEEZE_AT));
	const tickle = computed(() => pepper.pinches % SNEEZE_AT);
	const specks = computed(() => Array.from({ length: tickle }, (_, at) => at + 1));

	<div class="ele" data-tickle={tickle}>
		@if (tickle === SNEEZE_AT - 1) {
			<p class="ele-ah">ah…</p>
		}
		<div class="ele-box">
			@for (const round of [sneezes]; key round) {
				<div class="ele-sitter" data-sneezing={round > 0}>
					<img class="ele-body" src={ink('elephant')} alt="A baby elephant" />
					<img class="ele-eyes ele-open" src={ink('eyes-open')} alt="" />
					<img class="ele-eyes ele-shut" src={ink('eyes-shut')} alt="" />
					<i class="ele-trunk">
						<img class="ele-sniff" src={ink('trunk-rest')} alt="" />
					</i>
					@if (round > 0) {
						<>
							<img class="ele-blast" src={ink('trunk-blast')} alt="" />
							<i class="ele-blown">
								<img src={ink('pepper-1')} alt="" />
								<img src={ink('pepper-2')} alt="" />
							</i>
							<p class="ele-achoo">ACHOO!</p>
						</>
					}
				</div>
			}
			@for (const speck of specks; key speck) {
				<img class="ele-speck" data-at={speck} src={ink('pepper-' + ((speck % 3) + 1))} alt="" />
			}
		</div>
		<p class="ele-count">Sneezes: {sneezes}</p>
		<style>
			.ele {
				position: relative;
				width: 100%;
				height: 100%;
				overflow: hidden;
				color: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.ele-box {
				position: absolute;
				bottom: 10cqh;
				left: 6cqw;
				width: 92cqw;
				aspect-ratio: 200 / 220;
			}

			.ele-sitter,
			.ele-trunk {
				position: absolute;
				inset: 0;
			}

			.ele-sitter img {
				position: absolute;
				inset: 0;
				width: 100%;
			}

			.ele-shut,
			.ele-blast,
			.ele-blown,
			.ele-achoo {
				opacity: 0;
			}

			.ele:is([data-tickle='3'], [data-tickle='4']) .ele-shut {
				opacity: 1;
			}

			.ele:is([data-tickle='3'], [data-tickle='4']) .ele-open {
				opacity: 0;
			}

			.ele-speck {
				position: absolute;
				width: 17%;
				animation: ele-appear 0.4s 0.6s backwards;
			}

			.ele-speck[data-at='1'] {
				top: 47%;
				left: 5%;
			}

			.ele-speck[data-at='2'] {
				top: 36%;
				left: 14%;
			}

			.ele-speck[data-at='3'] {
				top: 56%;
				left: -1%;
			}

			.ele-speck[data-at='4'] {
				top: 41%;
				left: 1%;
			}

			.ele p {
				margin: 0;
			}

			.ele-ah {
				position: absolute;
				top: 6cqh;
				left: 4cqw;
				display: grid;
				place-items: center;
				width: 30cqw;
				aspect-ratio: 62 / 46;
				padding-bottom: 5cqw;
				background: url(/examples/ink/shared-fold-ah.svg) 0 0 / 100% 100% no-repeat;
				color: #2d2a24;
				font-size: 5.6cqw;
				animation: ele-appear 0.3s;
			}

			.ele-achoo {
				position: absolute;
				top: -14%;
				left: -4%;
				display: grid;
				place-items: center;
				width: 64%;
				aspect-ratio: 140 / 68;
				background: url(/examples/ink/shared-fold-achoo.svg) 0 0 / 100% 100% no-repeat;
				color: #2d2a24;
				font-size: 8cqw;
				font-weight: 800;
			}

			.ele-count {
				position: absolute;
				right: 0;
				bottom: 2.5cqh;
				left: 0;
				font-size: 5.6cqw;
				font-weight: 700;
				text-align: center;
			}

			[data-sneezing='true'] :is(.ele-blast, .ele-shut, .ele-achoo) {
				animation: ele-sneeze 1.3s steps(1, end);
			}

			[data-sneezing='true'] :is(.ele-trunk, .ele-open) {
				animation: ele-hide 1.3s steps(1, end);
			}

			@keyframes ele-sneeze {
				0%,
				99% {
					opacity: 1;
				}
			}

			@keyframes ele-hide {
				0%,
				99% {
					opacity: 0;
				}
			}

			@keyframes ele-appear {
				from {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.ele-speck {
					animation: ele-sniffed-in 0.5s 0.6s cubic-bezier(0.3, 0.1, 0.3, 1) backwards;
				}

				.ele:not([data-tickle='0']) .ele-sniff {
					transform-origin: 50% 51%;
					animation: ele-twitch 0.5s ease-in-out infinite alternate;
				}

				.ele[data-tickle='3'] .ele-sniff,
				.ele[data-tickle='4'] .ele-sniff {
					animation-duration: 0.22s;
				}

				[data-sneezing='true'] {
					animation: ele-jolt 0.7s cubic-bezier(0.3, 0.7, 0.4, 1);
				}

				[data-sneezing='true'] .ele-achoo {
					transform-origin: 70% 80%;
					animation:
						ele-sneeze 1.3s steps(1, end),
						ele-pop 0.25s cubic-bezier(0.3, 1.6, 0.6, 1);
				}

				[data-sneezing='true'] .ele-blown {
					position: absolute;
					top: 42%;
					left: 2%;
					display: flex;
					width: 28%;
					animation: ele-blown 0.7s cubic-bezier(0.1, 0.7, 0.3, 1) forwards;
				}

				.ele-blown img {
					position: static;
					width: 50%;
				}

				@keyframes ele-sniffed-in {
					from {
						transform: translate(-22cqw, 26cqh) scale(0.7);
					}
				}

				@keyframes ele-twitch {
					from {
						transform: rotate(-2deg);
					}

					to {
						transform: rotate(3deg);
					}
				}

				@keyframes ele-jolt {
					0% {
						transform: none;
					}

					12% {
						transform: translate(4%, 1%) rotate(4deg);
					}

					40% {
						transform: translate(-1%, 0) rotate(-1.5deg);
					}

					100% {
						transform: none;
					}
				}

				@keyframes ele-pop {
					from {
						transform: scale(0.3);
					}
				}

				@keyframes ele-blown {
					0% {
						opacity: 1;
						transform: translate(0, 0) rotate(0deg);
					}

					100% {
						opacity: 0;
						transform: translate(-60cqw, -24cqh) rotate(-90deg);
					}
				}
			}
		</style>
	</div>
}
