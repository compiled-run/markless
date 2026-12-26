import { computed, element, state } from '@markless/core';
import { TWO_APPS_FOLD_HOST, TWO_APPS_PAD_HOST, TWO_APPS_SNAP_HOST } from './two-apps-host.ts';

const HOSTS = { fold: TWO_APPS_FOLD_HOST, pad: TWO_APPS_PAD_HOST, snap: TWO_APPS_SNAP_HOST };
const SHUT = 0;
const FLAT = 180;

// The phone holds two apps built separately by scripts/two-apps.ts; what happens in it sounds through the docs page, as a playground's result does.
/** `pair` names the two apps the phone holds, `title` what the frame shows; both default to the pepper mill and the elephant. */
export default function TwoAppsFold(props: { readonly pair?: keyof typeof HOSTS; readonly title?: string }) @{
	const frame = element<HTMLIFrameElement>();
	let opened = state(FLAT);
	const fold = computed(() => (opened === FLAT ? 'open' : opened === SHUT ? 'shut' : 'part'));
	const said = computed(() => (opened === FLAT ? 'Open flat' : opened === SHUT ? 'Shut' : `Open ${opened} degree${opened === 1 ? '' : 's'}`));

	// The left half swings over the right one and the phone slides so what shows of it stays centred; its outside shows once the eye, 4 phone widths away, is past its plane.
	function pose() {
		const root = frame.contentDocument?.documentElement;
		if (!root) return;
		const turn = FLAT - opened;
		const angle = (turn * Math.PI) / 180;
		const shift = -0.24853 * (1 - Math.cos(Math.min(angle, Math.PI / 2)));
		root.style.setProperty('--turn', turn + 'deg');
		root.style.setProperty('--shift', (shift * 100).toFixed(3) + 'cqw');
		root.dataset.fold = turn === 0 ? 'open' : turn === FLAT ? 'shut' : 'part';
		root.toggleAttribute('data-past', 4 * Math.cos(angle) <= (shift - 0.00294) * Math.sin(angle));
	}

	function slide(event: Event & { currentTarget: HTMLInputElement }) {
		opened = event.currentTarget.valueAsNumber;
		pose();
	}

	async function listen() {
		const [{ listenForPresses, listenForUnlock, sheetsFor }, { VOICES }] = await Promise.all([import('../../docs/sound-listener.ts'), import('../../docs/sound-files.ts')]);
		const wire = () => {
			const doc = frame.contentDocument;
			if (!doc?.querySelector('.host')) return;
			pose();
			listenForUnlock(doc);
			listenForPresses(doc, VOICES, sheetsFor(doc, VOICES));
		};
		wire();
		frame.addEventListener('load', wire);
	}

	<figure class="two-apps-fold" data-fold={fold} onVisible={listen}>
		<iframe
			el={frame}
			class="code-frame"
			src={HOSTS[props.pair ?? 'fold'] + 'index.html'}
			title={props.title ?? 'A folding phone: a pepper mill on one half and an elephant on the other, each built on its own'}
		/>
		<div class="fold-slider">
			<img src="/examples/ink/shared-fold-icon-shut.svg" alt="" />
			<input type="range" min={SHUT} max={FLAT} step="1" value={opened} aria-label="Fold" aria-valuetext={said} onInput={slide} />
			<img src="/examples/ink/shared-fold-icon-open.svg" alt="" />
		</div>
		<style>
			.two-apps-fold {
				margin: var(--flow-block) 0;
			}

			.two-apps-fold iframe {
				height: 27rem;
			}

			.fold-slider {
				display: flex;
				gap: 0.75rem;
				align-items: center;
				max-width: 26rem;
				margin: 0.25rem auto 0;
				padding: 0 0.5rem;
			}

			.fold-slider img {
				flex: none;
				height: 2rem;
			}

			.fold-slider input {
				flex: 1;
				min-width: 0;
				height: 2.75rem;
				margin: 0;
				background: none;
				cursor: grab;
				appearance: none;
				touch-action: pan-y;
				-webkit-tap-highlight-color: transparent;
			}

			.fold-slider input:active {
				cursor: grabbing;
			}

			.fold-slider input::-webkit-slider-runnable-track {
				height: 0.2rem;
				border-radius: 1rem;
				background: var(--ink);
			}

			.fold-slider input::-moz-range-track {
				height: 0.2rem;
				border-radius: 1rem;
				background: var(--ink);
			}

			.fold-slider input::-webkit-slider-thumb {
				width: 1.9rem;
				height: 1.9rem;
				margin-top: -0.85rem;
				border: 2px solid var(--ink);
				border-radius: 50%;
				background: var(--pink);
				appearance: none;
			}

			.fold-slider input::-moz-range-thumb {
				box-sizing: border-box;
				width: 1.9rem;
				height: 1.9rem;
				border: 2px solid var(--ink);
				border-radius: 50%;
				background: var(--pink);
			}

			.fold-slider input:focus-visible {
				outline: none;
			}

			.fold-slider input:focus-visible::-webkit-slider-thumb {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.fold-slider input:focus-visible::-moz-range-thumb {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}
		</style>
	</figure>
}
