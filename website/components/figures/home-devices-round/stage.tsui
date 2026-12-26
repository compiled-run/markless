import { state, type Children } from '@markless/core';
import '../home-round/palette.css';
import INK from './devices.ink.svg?url';
import CASE from './cases.ink.svg?url';

export default function Stage({ app, first, children }: { app: string; first: string; children: Children }) @{
	let platform = state(first);

	<figure class="anatomy cafe-ink" data-app={app} data-platform={platform}>
		<div class="screen">
			<svg viewBox="0 0 420 260" aria-hidden="true">
				<use href={CASE + '#' + platform} />
			</svg>
			<div class="play">{children}</div>
		</div>
		<div class="targets" role="group" aria-label="Try this toy on another screen">
			@for (const kind of ['browser', 'phone', 'mac']; key kind) {
				<button type="button" class="target" aria-pressed={kind === platform} onClick={() => platform = kind}>
					<svg viewBox="0 0 60 48" aria-hidden="true">
						<use href={INK + '#' + kind} />
					</svg>
					<span>{kind === 'phone' ? 'iOS' : kind === 'mac' ? 'macOS' : 'Browser'}</span>
				</button>
			}
		</div>
		<style>
			figure {
				--browser:hidden;
				--phone:hidden;
				--mac:hidden;
				display:flex;
				align-items:center;
				gap:1.3rem;
				max-width:39rem;
				margin:1.2rem auto 1.6rem;
				user-select:none;
				-webkit-user-select:none;
			}
			[data-platform="browser"] { --browser:visible; }
			[data-platform="phone"] { --phone:visible; }
			[data-platform="mac"] { --mac:visible; }
			[data-app="putt"], [data-app="clockwork"] { flex-direction:row-reverse; }
			.screen { flex:1; width:100%; position:relative; }
			svg { display:block; width:100%; pointer-events:none; }
			.play { position:absolute; inset:16% 6% 13%; }
			[data-platform="phone"] .play { inset:12% 8% 14%; }
			[data-platform="mac"] .play { inset:6% 7% 23%; }
			.targets { display:flex; flex-direction:column; align-items:center; gap:.85rem; }
			.target { cursor:pointer;display:grid;place-items:center;padding:0;border:0;background:none;color:var(--ink);font:650 .91rem/1.5 'Shantell Sans',cursive; }
			.target svg { height:2.2rem; width:3rem; }
			.target span { padding-inline:.4em; }
			.target[aria-pressed="true"] span { background:var(--yellow);color:var(--on-accent);border-radius:48% 34% 39% 31%; }
			button:focus-visible { outline:2px dashed var(--ink); }
			@media(max-width:600px){
				figure[data-app] { flex-direction:column; gap:.3rem; }
				.targets { flex-direction:row; }
				.target svg { height:1.7rem; }
			}
		</style>
	</figure>
}
