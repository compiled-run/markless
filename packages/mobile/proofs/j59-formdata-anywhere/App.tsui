import { state } from '@markless/core';

function isEntries(value: unknown): boolean {
	return value instanceof globalThis.FormData;
}

function packed(name: string, value: string): string {
	const data = new FormData();
	data.append(name, value);
	data.append(name, value.toUpperCase());
	return [isEntries(data), isEntries({}), data.get(name), data.getAll(name).length].join(' ');
}

export default function App() @{
	let site = state('north');
	let result = state('none');
	<main>
		<h1>Entries</h1>
		<p>Result: {result}</p>
		<button onClick={() => (result = packed('site', site))}>Pack</button>
	</main>
}
