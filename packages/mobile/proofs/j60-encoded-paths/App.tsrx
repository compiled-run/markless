import { state } from '@markless/core';

function threadPath(id: string): string {
	return `/thread/${encodeURIComponent(id)}`;
}

export default function App() @{
	let id = state('mcp:one');
	let query = state('a b&c');
	<main>
		<h1>Encoded paths</h1>
		<p>Path: {threadPath(id)}</p>
		<p>Query: q={encodeURIComponent(query)}</p>
		<a href={threadPath(id)}>Open thread</a>
		<button
			onClick={() => {
				id = 'é/€ ?#';
				query = '100% sure';
			}}
		>
			Change
		</button>
	</main>
}
