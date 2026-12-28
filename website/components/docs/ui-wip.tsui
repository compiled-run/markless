// The cover every /ui page shows while tooling/ui-cover.ts has the flag on: the sign is put up once, the sky and the paint pot idle, and pointing at or pressing it swings the board.
import { state } from '@markless/core';

export default function UiWip({ docs }: { /** The sign stands in for a framework docs page, not a UI page. */ docs?: boolean }) @{
	let beat = state('a');

	<div class="ui-wip">
		<button
			type="button"
			class="stage"
			data-beat={beat}
			aria-label="A wooden sign reading Work in progress, hammered into a building site, with a hard hat on its post, planks, a traffic cone and a paint pot. Press to swing the sign."
			onClick={() => {
				beat = beat === 'a' ? 'b' : 'a';
			}}
		>
			<i class="layer scene" />
			<span class="sky">
				<i class="layer rays" />
				<i class="layer sun" />
				<i class="layer cloud-a" />
				<i class="layer cloud-b" />
				<i class="layer cloud-c" />
			</span>
			<i class="layer cone" />
			<i class="layer posts" />
			<span class="layer board-drop">
				<span class="layer board-swing">
					<i class="layer board" />
					<span class="words" aria-hidden="true">
						<b>WORK IN</b>
						<b>PROGRESS</b>
					</span>
				</span>
			</span>
			<span class="layer hat-drop">
				<i class="layer hat" />
			</span>
			<i class="layer brush" />
			<i class="layer bristles" />
			<i class="layer front" />
			<i class="layer drop" />
			<i class="layer ripple" />
			<i class="layer hammer-shadow" />
			<i class="layer hammer" />
		</button>
		<p class="ui-wip-note">
			@if (docs) {
				<span>This page is still being written.</span>
			} @else {
				<span>The <code>@markless/ui</code> docs are being rewritten.</span>
			}
		</p>
		<p class="ui-wip-note">
			<a href="/">{docs ? 'Back to the start of the docs' : 'Back to the framework docs'}</a>
		</p>

		<style>
			.ui-wip {
				margin: var(--space-m) 0;
				container-type: inline-size;
			}

			.ui-wip .stage {
				--u: calc(100cqw / 240);
				position: relative;
				display: block;
				width: 100%;
				aspect-ratio: 240 / 150;
				margin: 0 0 var(--space-s);
				padding: 0;
				border: 0;
				border-radius: calc(8 * var(--u));
				background: none;
				color: inherit;
				font: inherit;
				cursor: pointer;
				user-select: none;
				-webkit-user-select: none;
				-webkit-tap-highlight-color: transparent;
			}

			.ui-wip .stage:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			/* Only the button takes the pointer, so a part swinging out never moves the hit area. */
			.ui-wip .stage * {
				pointer-events: none;
			}

			.ui-wip .layer {
				position: absolute;
				inset: 0;
				background: 0 0 / 100% 100% no-repeat;
			}

			/* The drifting clouds wrap behind the frame's inner edge. */
			.ui-wip .sky {
				position: absolute;
				inset: calc(3 * var(--u));
				overflow: hidden;
				border-radius: calc(6 * var(--u));
			}

			.ui-wip .sky .layer {
				inset: calc(-3 * var(--u));
			}

			.ui-wip .scene {
				background-image: url(/examples/ink/ui-wip-sign-scene.light.svg);
			}

			.ui-wip .rays {
				background-image: url(/examples/ink/ui-wip-sign-rays.light.svg);
			}

			.ui-wip .sun {
				background-image: url(/examples/ink/ui-wip-sign-sun.light.svg);
			}

			.ui-wip .cloud-a {
				background-image: url(/examples/ink/ui-wip-sign-cloud-a.light.svg);
			}

			.ui-wip .cloud-b {
				background-image: url(/examples/ink/ui-wip-sign-cloud-b.light.svg);
			}

			.ui-wip .cloud-c {
				background-image: url(/examples/ink/ui-wip-sign-cloud-c.light.svg);
			}

			.ui-wip .cone {
				background-image: url(/examples/ink/ui-wip-sign-cone.light.svg);
			}

			.ui-wip .posts {
				background-image: url(/examples/ink/ui-wip-sign-posts.light.svg);
			}

			.ui-wip .board {
				background-image: url(/examples/ink/ui-wip-sign-board.light.svg);
			}

			.ui-wip .hat {
				background-image: url(/examples/ink/ui-wip-sign-hat.light.svg);
			}

			.ui-wip .brush {
				background-image: url(/examples/ink/ui-wip-sign-brush.light.svg);
			}

			.ui-wip .bristles {
				background-image: url(/examples/ink/ui-wip-sign-bristles.light.svg);
			}

			.ui-wip .front {
				background-image: url(/examples/ink/ui-wip-sign-front.light.svg);
			}

			.ui-wip .drop {
				background-image: url(/examples/ink/ui-wip-sign-drop.light.svg);
			}

			.ui-wip .ripple {
				background-image: url(/examples/ink/ui-wip-sign-ripple.light.svg);
			}

			.ui-wip .hammer-shadow {
				background-image: url(/examples/ink/ui-wip-sign-hammer-shadow.light.svg);
			}

			.ui-wip .hammer {
				background-image: url(/examples/ink/ui-wip-sign-hammer.light.svg);
			}

			html.dark .ui-wip .scene {
				background-image: url(/examples/ink/ui-wip-sign-scene.dark.svg);
			}

			html.dark .ui-wip .rays {
				background-image: url(/examples/ink/ui-wip-sign-rays.dark.svg);
			}

			html.dark .ui-wip .sun {
				background-image: url(/examples/ink/ui-wip-sign-sun.dark.svg);
			}

			html.dark .ui-wip .cloud-a {
				background-image: url(/examples/ink/ui-wip-sign-cloud-a.dark.svg);
			}

			html.dark .ui-wip .cloud-b {
				background-image: url(/examples/ink/ui-wip-sign-cloud-b.dark.svg);
			}

			html.dark .ui-wip .cloud-c {
				background-image: url(/examples/ink/ui-wip-sign-cloud-c.dark.svg);
			}

			html.dark .ui-wip .cone {
				background-image: url(/examples/ink/ui-wip-sign-cone.dark.svg);
			}

			html.dark .ui-wip .posts {
				background-image: url(/examples/ink/ui-wip-sign-posts.dark.svg);
			}

			html.dark .ui-wip .board {
				background-image: url(/examples/ink/ui-wip-sign-board.dark.svg);
			}

			html.dark .ui-wip .hat {
				background-image: url(/examples/ink/ui-wip-sign-hat.dark.svg);
			}

			html.dark .ui-wip .brush {
				background-image: url(/examples/ink/ui-wip-sign-brush.dark.svg);
			}

			html.dark .ui-wip .bristles {
				background-image: url(/examples/ink/ui-wip-sign-bristles.dark.svg);
			}

			html.dark .ui-wip .front {
				background-image: url(/examples/ink/ui-wip-sign-front.dark.svg);
			}

			html.dark .ui-wip .drop {
				background-image: url(/examples/ink/ui-wip-sign-drop.dark.svg);
			}

			html.dark .ui-wip .ripple {
				background-image: url(/examples/ink/ui-wip-sign-ripple.dark.svg);
			}

			html.dark .ui-wip .hammer-shadow {
				background-image: url(/examples/ink/ui-wip-sign-hammer-shadow.dark.svg);
			}

			html.dark .ui-wip .hammer {
				background-image: url(/examples/ink/ui-wip-sign-hammer.dark.svg);
			}

			.ui-wip .words {
				position: absolute;
				left: calc(50 * var(--u));
				top: calc(34 * var(--u));
				width: calc(140 * var(--u));
				height: calc(54 * var(--u));
				display: flex;
				flex-direction: column;
				transform: rotate(-3deg);
				transform-origin: calc(70 * var(--u)) calc(94 * var(--u));
			}

			.ui-wip .words b {
				display: block;
				height: calc(27 * var(--u));
				color: #2d2a24;
				font-family: 'Joy Elia', 'Joy Elia fallback', sans-serif;
				font-size: calc(19 * var(--u));
				font-weight: 700;
				line-height: calc(29 * var(--u));
				letter-spacing: 0.06em;
				text-align: center;
				white-space: nowrap;
			}

			/* Pivots: the board's middle, its top-left nail, the post top under the hat, the hammer's grip, the cone's foot, the sun's middle. */
			.ui-wip .board-drop {
				transform-origin: 50% 40.7%;
				animation: ui-wip-board-drop 2.4s both;
			}

			.ui-wip .board-swing {
				transform-origin: 29.74% 27.22%;
			}

			.ui-wip .hat-drop,
			.ui-wip .hat {
				transform-origin: 29.4% 16.96%;
			}

			.ui-wip .hat-drop {
				animation: ui-wip-hat-drop 2.4s both;
			}

			.ui-wip .hammer {
				transform-origin: 70% 92.4%;
				animation: ui-wip-hammer 2.4s both;
			}

			.ui-wip .hammer-shadow {
				animation: ui-wip-hammer-shadow 2.4s both;
			}

			.ui-wip .cone {
				transform-origin: 88.33% 93.33%;
			}

			.ui-wip .rays {
				transform-origin: 11.67% 18.67%;
				animation: ui-wip-rays 4s ease-in-out infinite alternate;
			}

			.ui-wip .cloud-a {
				animation: ui-wip-cloud-a 70s linear infinite;
			}

			.ui-wip .cloud-b {
				animation: ui-wip-cloud-b 95s linear infinite;
			}

			.ui-wip .cloud-c {
				animation: ui-wip-cloud-c 120s linear infinite;
			}

			.ui-wip .brush {
				animation: ui-wip-brush 7s 2.4s infinite both;
			}

			.ui-wip .bristles {
				opacity: 0;
				animation: ui-wip-bristles 7s 2.4s infinite both;
			}

			.ui-wip .drop {
				opacity: 0;
				transform-origin: 44.25% 76.55%;
				animation: ui-wip-drop 7s 2.4s infinite both;
			}

			.ui-wip .ripple {
				opacity: 0;
				transform-origin: 44.25% 80.27%;
				animation: ui-wip-ripple 7s 2.4s infinite both;
			}

			.ui-wip .stage:is(:hover, :focus-visible) .board-swing {
				animation: ui-wip-swing-a 2s both;
			}

			.ui-wip .stage[data-beat='b']:is(:hover, :focus-visible) .board-swing {
				animation-name: ui-wip-swing-b;
			}

			.ui-wip .stage:is(:hover, :focus-visible) .hat {
				animation: ui-wip-hop-a 1.1s 0.08s both;
			}

			.ui-wip .stage[data-beat='b']:is(:hover, :focus-visible) .hat {
				animation-name: ui-wip-hop-b;
			}

			.ui-wip .stage:is(:hover, :focus-visible) .cone {
				animation: ui-wip-nudge-a 1.3s 0.12s both;
			}

			.ui-wip .stage[data-beat='b']:is(:hover, :focus-visible) .cone {
				animation-name: ui-wip-nudge-b;
			}

			@keyframes ui-wip-board-drop {
				0% { transform: translate(0%, -9.33%) rotate(-2deg); opacity: 0; animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45); }
				6% { opacity: 1; }
				20% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				25% { transform: translate(0%, -1.6%) rotate(0.6deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				30% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				33% { transform: translate(0%, -0.5%) rotate(-0.2deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				36%, 42% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				43% { transform: translate(0.2%, 0.5%) rotate(0.5deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				46%, 52% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				53% { transform: translate(0.2%, 0.5%) rotate(0.5deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				56%, 100% { transform: translate(0%, 0%) rotate(0deg); opacity: 1; }
			}

			@keyframes ui-wip-hat-drop {
				0%, 64% { transform: translateY(-6.67%) rotate(0deg); opacity: 0; animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45); }
				68% { opacity: 1; }
				73% { transform: translateY(0) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				78% { transform: translateY(0) rotate(-9deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				84% { transform: translateY(0) rotate(6deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				89% { transform: translateY(0) rotate(-3.5deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				94% { transform: translateY(0) rotate(1.5deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				97% { transform: translateY(0) rotate(-0.5deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				100% { transform: translateY(0) rotate(0deg); opacity: 1; }
			}

			@keyframes ui-wip-hammer {
				0%, 25% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				37% { transform: translate(11.18%, -25.89%) rotate(56.9deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				42% { transform: translate(11.18%, -25.89%) rotate(30.9deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				47% { transform: translate(11.18%, -25.89%) rotate(56.9deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				52% { transform: translate(11.18%, -25.89%) rotate(30.9deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				55% { transform: translate(11.18%, -25.89%) rotate(37deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				60% { transform: translate(11.18%, -25.89%) rotate(46deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				72% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				75% { transform: translate(0%, -0.8%) rotate(-3deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				78%, 100% { transform: translate(0%, 0%) rotate(0deg); }
			}

			@keyframes ui-wip-hammer-shadow {
				0%, 25% { opacity: 1; }
				29%, 70% { opacity: 0; }
				74%, 100% { opacity: 1; }
			}

			@keyframes ui-wip-swing-a {
				0% { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				13% { transform: rotate(11deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				29% { transform: rotate(-6.5deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				44% { transform: rotate(4deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				58% { transform: rotate(-2.4deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				71% { transform: rotate(1.3deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				83% { transform: rotate(-0.6deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				92% { transform: rotate(0.2deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				100% { transform: rotate(0deg); }
			}

			@keyframes ui-wip-swing-b {
				0% { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				13% { transform: rotate(11deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				29% { transform: rotate(-6.5deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				44% { transform: rotate(4deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				58% { transform: rotate(-2.4deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				71% { transform: rotate(1.3deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				83% { transform: rotate(-0.6deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				92% { transform: rotate(0.2deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				100% { transform: rotate(0deg); }
			}

			@keyframes ui-wip-hop-a {
				0% { transform: translateY(0) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				20% { transform: translateY(-6%) rotate(-12deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				38% { transform: translateY(0) rotate(2deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				48% { transform: translateY(-1.6%) rotate(5deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				58% { transform: translateY(0) rotate(0deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				70% { transform: translateY(0) rotate(-3deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				82% { transform: translateY(0) rotate(1.4deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				92% { transform: translateY(0) rotate(-0.5deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				100% { transform: translateY(0) rotate(0deg); }
			}

			@keyframes ui-wip-hop-b {
				0% { transform: translateY(0) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				20% { transform: translateY(-6%) rotate(-12deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				38% { transform: translateY(0) rotate(2deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				48% { transform: translateY(-1.6%) rotate(5deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				58% { transform: translateY(0) rotate(0deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				70% { transform: translateY(0) rotate(-3deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				82% { transform: translateY(0) rotate(1.4deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				92% { transform: translateY(0) rotate(-0.5deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				100% { transform: translateY(0) rotate(0deg); }
			}

			@keyframes ui-wip-nudge-a {
				0% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				10% { transform: translate(-0.075%, -1.95%) rotate(-7deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				20% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				29% { transform: translate(0.038%, -1.393%) rotate(5deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				38% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				46% { transform: translate(-0.013%, -0.837%) rotate(-3deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				54% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				61% { transform: translate(0.004%, -0.447%) rotate(1.6deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				68% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				74% { transform: translate(0%, -0.167%) rotate(-0.6deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				80%, 100% { transform: translate(0%, 0%) rotate(0deg); }
			}

			@keyframes ui-wip-nudge-b {
				0% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				10% { transform: translate(-0.075%, -1.95%) rotate(-7deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				20% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				29% { transform: translate(0.038%, -1.393%) rotate(5deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				38% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				46% { transform: translate(-0.013%, -0.837%) rotate(-3deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				54% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				61% { transform: translate(0.004%, -0.447%) rotate(1.6deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				68% { transform: translate(0%, 0%) rotate(0deg); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				74% { transform: translate(0%, -0.167%) rotate(-0.6deg); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				80%, 100% { transform: translate(0%, 0%) rotate(0deg); }
			}

			@keyframes ui-wip-rays {
				from { transform: scale(0.93) rotate(-4deg); opacity: 0.85; }
				to { transform: scale(1.06) rotate(4deg); opacity: 1; }
			}

			@keyframes ui-wip-cloud-a {
				0% { transform: translateX(0%); }
				15.38% { transform: translateX(17.08%); }
				15.39% { transform: translateX(-94.0%); }
				100% { transform: translateX(0%); }
			}

			@keyframes ui-wip-cloud-b {
				0% { transform: translateX(0%); }
				13.37% { transform: translateX(14.33%); }
				13.38% { transform: translateX(-92.83%); }
				100% { transform: translateX(0%); }
			}

			@keyframes ui-wip-cloud-c {
				0% { transform: translateX(0%); }
				83.68% { transform: translateX(88.83%); }
				83.69% { transform: translateX(-17.33%); }
				100% { transform: translateX(0%); }
			}

			@keyframes ui-wip-brush {
				0%, 50% { transform: translate(0%, 0%); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				56% { transform: translate(5.3%, -5.3%); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				59%, 82% { transform: translate(4.95%, -4.95%); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				88% { transform: translate(-0.2%, 0.2%); animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				91%, 100% { transform: translate(0%, 0%); }
			}

			@keyframes ui-wip-bristles {
				0%, 50% { transform: translate(0%, 0%); opacity: 0; animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				56% { transform: translate(5.3%, -5.3%); opacity: 1; animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				59%, 82% { transform: translate(4.95%, -4.95%); opacity: 1; animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				88% { transform: translate(-0.2%, 0.2%); opacity: 0; animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				91%, 100% { transform: translate(0%, 0%); opacity: 0; }
			}

			@keyframes ui-wip-drop {
				0%, 59% { transform: translateY(0%) scale(0); opacity: 0; }
				60% { transform: translateY(0%) scale(0.15); opacity: 1; animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				74% { transform: translateY(0%) scale(1); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
				78% { transform: translateY(0%) scale(0.9, 1.25); animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
				81% { transform: translateY(2.12%) scale(0.85, 1.15); opacity: 1; }
				82% { transform: translateY(2.4%) scale(0.85, 1.15); opacity: 0; }
				83%, 100% { transform: translateY(0%) scale(0); opacity: 0; }
			}

			@keyframes ui-wip-ripple {
				0%, 81% { transform: scale(0.3); opacity: 0; }
				82% { transform: scale(0.45); opacity: 1; animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
				92%, 100% { transform: scale(1.6); opacity: 0; }
			}

			@media (prefers-reduced-motion: reduce) {
				.ui-wip .stage * {
					animation: none !important;
				}
			}

			.ui-wip .ui-wip-note {
				margin: 0;
				text-align: center;
			}

			.ui-wip .ui-wip-note + .ui-wip-note {
				margin-top: 0.4em;
			}
		</style>
	</div>
}
