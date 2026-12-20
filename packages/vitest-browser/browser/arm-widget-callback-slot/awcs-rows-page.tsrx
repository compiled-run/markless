import { state } from '@markless/core';
import { DrawerContent, DrawerRoot, DrawerTrigger } from './drawer-family.tsrx';
import { FoldContent, FoldRoot, FoldTrigger } from './fold-family.tsrx';

function RowBody() @{
	<div data-body>
		<FoldRoot>
			<FoldTrigger>More</FoldTrigger>
			<FoldContent>Details</FoldContent>
		</FoldRoot>
	</div>
}

function Row({ name }) @{
	let isOpen = state(false);

	<div>
		<DrawerRoot open={isOpen} onChange={(open: boolean) => (isOpen = open)}>
			<DrawerTrigger>{name}</DrawerTrigger>
			<DrawerContent>
				@if (isOpen) {
					<RowBody />
				}
			</DrawerContent>
		</DrawerRoot>
	</div>
}

export default function AwcsRowsPage() @{
	const names = ['alpha', 'bravo'];

	<ul>
		@for (const name of names; key name) {
			<li>
				<Row name={name} />
			</li>
		}
	</ul>
}
