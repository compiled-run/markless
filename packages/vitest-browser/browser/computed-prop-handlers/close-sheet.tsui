import { state } from '@markless/core';

export default function CloseSheet({ name, closeHref }: { readonly name: string; readonly closeHref: string }) @{
	let closedTo = state('');

	function closeOnEscape(event: KeyboardEvent) {
		if (event.key === 'Escape') closedTo = closeHref;
	}

	<dialog open data-sheet={name} onDocumentKeyDown={closeOnEscape}>
		<output>{closedTo}</output>
		<button type="button" onClick={() => (closedTo = `${closeHref}#button`)}>Close</button>
	</dialog>
}
