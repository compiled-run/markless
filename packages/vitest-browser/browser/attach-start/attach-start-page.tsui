import { state } from '@markless/core';

function mark(element: HTMLElement) {
	element.setAttribute('data-runs', String(Number(element.getAttribute('data-runs') ?? 0) + 1));
}

function markWithCleanup(element: HTMLElement) {
	mark(element);
	return () => {
		const body = element.ownerDocument.body;
		body.setAttribute('data-cleanups', String(Number(body.getAttribute('data-cleanups') ?? 0) + 1));
	};
}

export default function AttachStartPage() @{
	let ran = state('no');
	let shown = state(false);

	<main>
		<p data-plain>{ran}</p>
		<button type="button" data-outside onClick={() => (ran = 'clicked')}>
			wake
		</button>
		<div data-host attach={mark}>
			<button type="button" data-inside onClick={() => (ran = 'inside')}>
				inside
			</button>
		</div>
		<div data-self attach={mark} onClick={() => (ran = 'self')}>
			self
		</div>
		<div data-visible attach={mark} onVisible={() => {}}>
			visible
		</div>
		<div data-idle attach={mark} onIdle={() => {}}>
			idle
		</div>
		<div data-old attach={mark} onIdle={() => {}}>
			<button type="button" data-old-inside onClick={() => (ran = 'old')}>
				old
			</button>
		</div>
		<div data-default attach={mark}>default</div>
		<div data-later attach={mark} hidden={!shown}>
			later
		</div>
		<div data-zero attach={mark} style={{ width: 0, height: 0, overflow: 'hidden' }} />
		<ul>
			@for (const row of ['a', 'b']; key row) {
				<li data-default-row attach={mark}>{row}</li>
			}
		</ul>
		<button type="button" data-show onClick={() => (shown = !shown)}>
			show
		</button>
		@if (shown) {
			<>
				<div data-shown-plain attach={markWithCleanup}>
					plain arm
				</div>
				<div data-shown-visible attach={mark} onVisible={() => {}}>
					visible arm
				</div>
			</>;
		}
		<div data-below style={{ marginTop: '300vh' }} attach={mark}>
			below
		</div>
		<div data-below-visible style={{ marginTop: '100vh' }} attach={mark} onVisible={() => {}}>
			below, on screen
		</div>
	</main>;
}
