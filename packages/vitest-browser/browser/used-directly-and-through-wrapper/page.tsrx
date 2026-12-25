import { state } from '@markless/core';
import { Between, Handing, HandingLoader, Loader, Opener, Outer, Tree } from './parts.tsrx';

export default function Page() @{
	let name = state('Ann');
	let rows = state([{ id: 1, name: 'Row' }]);
	<main>
		<button
			type="button"
			data-rename
			onClick={() => {
				name += '!';
				rows[0].name += '!';
			}}
		>
			rename
		</button>
		<div data-place="direct 1"><Opener label={name} /></div>
		<div data-place="direct 2"><Opener label={name} /></div>
		<div data-place="direct 3"><Opener label={name} /></div>
		<div data-place="direct 4"><Opener label={name} /></div>
		<div data-place="wrapped"><Handing label={name} /></div>
		<div data-place="direct @try"><Loader label={name} /></div>
		<div data-place="recursive"><Tree label={name} depth={0} /></div>
		<div data-place="wrapped twice"><Outer title={name} /></div>
		<div data-place="entered partway"><Between label={name} /></div>
		<div data-place="wrapped @try"><HandingLoader label={name} /></div>
		<div data-place="direct in a row">
			@for (const row of rows; key row.id) {
				<Opener label={row.name} />
			}
		</div>
		<div data-place="wrapped in a row">
			@for (const row of rows; key row.id) {
				<Handing label={row.name} />
			}
		</div>
	</main>
}
