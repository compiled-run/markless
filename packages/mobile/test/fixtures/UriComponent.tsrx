import { state } from '@markless/core';

function threadPath(id: string): string {
	return `/thread/${encodeURIComponent(id)}`;
}

export function UriComponent() @{
	let id = state('mcp:one');
	let name = state('a b&c');

	<section>
		<a href={threadPath(id)}>{threadPath(id)}</a>
		<p>query q={encodeURIComponent(name)}</p>
		<p>kept {encodeURIComponent("-_.!~*'()AZaz09")}</p>
		<button onClick={() => { id = 'é/€ 😀?#'; name = '100% sure'; }}>Change</button>
	</section>
}
