import { state } from '@markless/core';
import { Dialog } from './dialog.tsrx';
import { Sheet } from './sheet.tsrx';

type OpenerProps = { readonly list: { readonly rows: readonly string[] }; readonly id: string };

export function Opener({ list, id }: OpenerProps) @{
	let open = state(false);
	let seen = state('');
	const start = () => {
		seen = `${seen}opened ${list.rows.length};`;
		open = true;
	};
	<div data-shape={id}>
		<button data-open={id} onClick={start}>open</button>
		<output data-seen={id}>{seen}</output>
		<Dialog open={open} onChange={(next) => { seen = `${seen}changed ${next} ${list.rows.length};`; open = next; }}><b data-inside>inside</b></Dialog>
	</div>
}

export function ArmOpener({ list, id }: OpenerProps) @{
	let open = state(false);
	let seen = state('');
	let shown = state(false);
	<div data-shape={id}>
		<button data-show={id} onClick={() => (shown = true)}>show</button>
		<button data-open={id} onClick={() => { seen = `${seen}opened ${list.rows.length};`; open = true; }}>open</button>
		<output data-seen={id}>{seen}</output>
		@if (shown) {
			<Dialog open={open} onChange={(next) => { seen = `${seen}changed ${next} ${list.rows.length};`; open = next; }}><b data-inside>inside</b></Dialog>
		}
	</div>
}

export function SheetOpener({ list, id }: OpenerProps) @{
	let open = state(false);
	let seen = state('');
	<div data-shape={id}>
		<button data-open={id} onClick={() => { seen = `${seen}opened ${list.rows.length};`; open = true; }}>open</button>
		<output data-seen={id}>{seen}</output>
		<Sheet open={open} onChange={(next) => { seen = `${seen}changed ${next} ${list.rows.length};`; open = next; }}><b data-inside>inside</b></Sheet>
	</div>
}
