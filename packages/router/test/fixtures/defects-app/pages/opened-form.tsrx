import { state } from '@markless/core';
import { FormBeside, OpenedForm } from '../src/opened-form.tsrx';

export default function OpenedFormPage() @{
	let open = state(false);
	<main>
		<button type="button" data-toggle-page="" onClick={() => (open = !open)}>Page</button>
		@if (open) { <OpenedForm name="page" /> }
		<FormBeside />
	</main>
}
