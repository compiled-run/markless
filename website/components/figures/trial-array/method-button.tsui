// A real button drawn as a pink ink tab, labelled with the array method it calls.
import { computed } from '@markless/core';
import { button } from '../ink/button.art.ts';
import INK from '../ink/button.ink.svg?url';

export default function MethodButton({
	name,
	off,
	onPress,
}: {
	/** The method name, written in the code face. */
	readonly name: string;
	/** True when the list refuses this method right now; the press still runs, so the live region can say why. */
	readonly off?: boolean;
	readonly onPress: () => void;
}) @{
	const tab = button;
	const disabled = computed(() => (off === true ? 'true' : 'false'));

	<button type="button" class="method" aria-disabled={disabled} onClick={() => onPress()}>
		<svg viewBox={'0 0 ' + tab.width + ' ' + tab.height} preserveAspectRatio="none" aria-hidden="true">
			<use class="side" href={INK + tab.side} />
			<use class="face" href={INK + tab.face} />
			<use class="wash" href={INK + tab.wash} />
			<use class="edge" href={INK + tab.ink} />
		</svg>
		<code class="label">{name}</code>
		<style>
			.method {
				position: relative;
				display: inline-grid;
				place-items: center;
				min-width: 4.75rem;
				height: 2.75rem;
				padding: 0 0.7rem 0.3rem;
				border: 0;
				background: none;
				color: var(--on-accent);
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			svg {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.label {
				position: relative;
				padding: 0;
				background: none;
				color: inherit;
				font: 600 0.95rem/1 var(--font-mono);
			}

			.method:active svg,
			.method:active .label {
				transform: translateY(2px);
			}

			.face {
				fill: var(--paper);
			}

			.wash {
				fill: var(--pink);
				opacity: 0.9;
			}

			.side {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.6;
				stroke-linecap: round;
				opacity: 0.8;
			}

			.edge {
				fill: var(--ink);
			}

			.method[aria-disabled='true'] {
				color: var(--ink);
				cursor: default;
			}

			.method[aria-disabled='true'] .wash {
				opacity: 0;
			}

			.method[aria-disabled='true'] :is(.label, svg) {
				opacity: 0.45;
				transform: none;
			}

			.method:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
				border-radius: 10px;
			}
		</style>
	</button>
}
