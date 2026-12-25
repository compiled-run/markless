import { state } from '@markless/core';
import { Ask } from './deeper.tsrx';
import { Confirm } from './panel.tsrx';

type Named = { readonly name: string };

export function Settings({ name }: Named) @{
	<div>
		<h2>{name}</h2>
		<Plain name={name} />
		<Deeper name={`${name}-deeper`} />
		<InArm name={name} />
		<Rows name={`${name}-rows`} />
	</div>
}

function Plain({ name }: Named) @{
	let asking = state(false);
	<div data-owner={name}>
		<button data-ask={name} onClick={() => (asking = true)}>ask</button>
		<Confirm open={asking} id={name} onClose={() => (asking = false)} />
	</div>
}

function Deeper({ name }: Named) @{
	let asking = state(false);
	<div data-owner={name}>
		<button data-ask={name} onClick={() => (asking = true)}>ask</button>
		<Ask open={asking} id={name} onClose={() => (asking = false)} />
	</div>
}

function InArm({ name }: Named) @{
	let asking = state(false);
	let shown = state(false);
	<div data-owner={`${name}-arm`}>
		<button data-show={`${name}-arm`} onClick={() => (shown = true)}>show</button>
		<button data-ask={`${name}-arm`} onClick={() => (asking = true)}>ask</button>
		@if (shown) {
			<Confirm open={asking} id={name} onClose={() => (asking = false)} />
		}
	</div>
}

function Rows({ name }: Named) @{
	let asked = state('');
	const rows = state([{ id: name + '-one' }, { id: name + '-two' }]);
	<ul>
		@for (const row of rows; key row.id) {
			<li data-owner={row.id}>
				<button data-ask={row.id} onClick={() => (asked = row.id)}>ask</button>
				<Confirm open={asked !== ''} id={row.id} onClose={() => (asked = '')} />
			</li>
		}
	</ul>
}
