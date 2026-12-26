import { pad } from '@hop/presses';
import type { Press } from '@hop/presses';

const ink = (name: string) => '/examples/ink/shared-pad-' + name + '.svg';

export default function Controller() @{
	function press(move: Press) {
		pad.presses.push(move);
	}

	// A pointer presses on the way down, as a real key does; Enter and Space arrive as a click with no pointer.
	function keyed(event: MouseEvent, move: Press) {
		if (event.detail === 0) press(move);
	}

	function arrows(event: KeyboardEvent) {
		if (event.key === 'ArrowLeft') return press('left');
		if (event.key === 'ArrowRight') return press('right');
		if (event.key === 'ArrowUp') return press('jump');
	}

	<div class="pad" onKeyDown={arrows}>
		<button
			type="button"
			class="pad-key pad-left"
			aria-label="Left"
			onPointerDown={() => press('left')}
			onClick={(event) => keyed(event, 'left')}
		>
			<img src={ink('arm')} alt="" />
		</button>
		<button
			type="button"
			class="pad-key pad-right"
			aria-label="Right"
			onPointerDown={() => press('right')}
			onClick={(event) => keyed(event, 'right')}
		>
			<img src={ink('arm')} alt="" />
		</button>
		<button
			type="button"
			class="pad-key pad-jump"
			aria-label="Jump"
			onPointerDown={() => press('jump')}
			onClick={(event) => keyed(event, 'jump')}
		>
			<img src={ink('jump')} alt="" />
		</button>
		<style>
			.pad {
				position: relative;
				width: 100%;
				height: 100%;
				user-select: none;
				-webkit-user-select: none;
				-webkit-touch-callout: none;
			}

			.pad-key {
				position: absolute;
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
				-webkit-tap-highlight-color: transparent;
			}

			.pad-key img {
				display: block;
				width: 100%;
				pointer-events: none;
				-webkit-user-drag: none;
			}

			.pad-key:focus-visible {
				border-radius: 20%;
				outline: 2px solid var(--ink);
				outline-offset: 2px;
			}

			.pad-left,
			.pad-right {
				top: 24cqh;
				width: 36cqw;
			}

			.pad-left {
				left: 11cqw;
			}

			.pad-right {
				right: 11cqw;
			}

			.pad-right img {
				transform: scaleX(-1);
			}

			.pad-jump {
				top: 54cqh;
				left: 25cqw;
				width: 50cqw;
				border-radius: 50%;
			}

			.pad-jump:focus-visible {
				border-radius: 50%;
			}

			.pad-key:active img {
				translate: 0 3%;
				scale: 0.94;
			}
		</style>
	</div>
}
