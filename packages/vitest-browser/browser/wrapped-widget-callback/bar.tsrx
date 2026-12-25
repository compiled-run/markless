import { ArmOpener, Opener, SheetOpener } from './opener.tsrx';

export function Bar({ list, id }: { readonly list: { readonly rows: readonly string[] }; readonly id: string }) @{
	<nav>
		<Opener list={list} id={`${id}-plain`} />
		<SheetOpener list={list} id={`${id}-sheet`} />
		<ArmOpener list={list} id={`${id}-arm`} />
	</nav>
}
