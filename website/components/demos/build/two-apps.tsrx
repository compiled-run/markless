import { element } from '@markless/core';
import BrowserFrame from '../../docs/browser-frame.tsrx';
import { TWO_APPS_HOST } from './two-apps-host.ts';

// The page holds two apps built separately by scripts/two-apps.ts; presses in it sound through the docs page, as a playground's result does.
export default function TwoApps() @{
	const frame = element<HTMLIFrameElement>();

	async function listen() {
		const [{ listenForPresses, listenForUnlock, sheetsFor }, { VOICES }] = await Promise.all([import('../../docs/sound-listener.ts'), import('../../docs/sound-files.ts')]);
		const wire = () => {
			const doc = frame.contentDocument;
			if (!doc?.querySelector('.host')) return;
			listenForUnlock(doc);
			listenForPresses(doc, VOICES, sheetsFor(doc, VOICES));
		};
		wire();
		frame.addEventListener('load', wire);
	}

	<figure class="two-apps" onVisible={listen}>
		<BrowserFrame address="inkwell.shop">
			<iframe
				el={frame}
				class="code-frame"
				src={TWO_APPS_HOST + 'index.html'}
				title="A shop and a chat widget, each built on its own, on one page"
			/>
		</BrowserFrame>
		<style>
			.two-apps {
				margin: var(--flow-block) 0;
			}

			.two-apps iframe {
				height: 17rem;
			}
		</style>
	</figure>
}
