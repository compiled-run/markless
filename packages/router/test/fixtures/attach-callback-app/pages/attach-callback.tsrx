import { state } from '@markless/core';
import { PingPanel } from '../src/ping-panel.tsrx';
import { PingListen, PingWatch, Shown } from '../src/ping-watch.tsrx';

type Item = { readonly id: string };

function PingRows({ items, onSeen }: { readonly items: ReadonlyArray<Item>; readonly onSeen: (id: string) => void }) @{
	<ul>
		@for (const item of items; key item.id) {
			<li data-ping={'own-' + item.id} attach={(el) => { el.addEventListener('ping', () => onSeen(item.id)); }}>{item.id}</li>
		}
	</ul>
}

export default function AttachCallbackPage() @{
	let log = state('');
	let name = state('one');
	let items = state<Item[]>([{ id: 'a' }]);
	<main>
		<button type="button" data-rename onClick={() => (name = 'two')}>rename</button>
		<button type="button" data-add onClick={() => (items = [...items, { id: 'b' }])}>add</button>
		<PingWatch id={name} onSeen={(id: string) => (log = `${log}direct ${id};`)} />
		<PingPanel id="panel" onPick={(id: string) => (log = `${log}${id};`)} />
		<PingListen onPing={(event: Event) => (log = `${log}${event.type};`)} />
		<ul>
			@for (const item of items; key item.id) {
				<li><PingWatch id={'row-' + item.id} onSeen={(id: string) => (log = `${log}${item.id} ${id};`)} /></li>
			}
		</ul>
		<PingRows items={items} onSeen={(id: string) => (log = `${log}own ${id};`)} />
		<Shown onShown={(id: string) => (log = `${log}${id};`)} />
		<output data-picked>{log}</output>
	</main>
}
