import { computed, state } from '@markless/core';
import { Link } from '@markless/router';

async function greet(name: string) {
	await new Promise((done) => setTimeout(done, 5));
	return `Hello ${name}`;
}

export default function Form() @{
	let name = state('Ada');
	const greeting = computed(async () => await greet(name));

	<main>
		<Link href="/plain">Plain</Link>
		<form onSubmit={async (event) => {
			event.preventDefault();
			await greet(name);
		}}>
			<input name="name" value={name} onInput={(event) => (name = event.currentTarget.value)} />
			<button type="submit">Save</button>
		</form>
		@try {
			<p>{greeting}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
