import { state } from '@markless/core';
import { navigate } from '@markless/router';

export default function Home() @{
	let focused = state(0);
	let left = state(0);
	let site = state('');
	<main>
		<title>Home</title>
		<h1>Home page</h1>
		<input
			aria-label="Site name"
			value={site}
			onInput={(event) => (site = event.currentTarget.value)}
			onFocus={() => (focused = focused + 1)}
			onBlur={() => (left = left + 1)}
			onKeyUp={(event) => {
				if (event.key === 'Enter') navigate('/next');
			}}
		/>
		<p>{`Focused ${focused}`}</p>
		<p>{`Left ${left}`}</p>
	</main>
}
