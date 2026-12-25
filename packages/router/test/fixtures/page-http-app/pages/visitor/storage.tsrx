import { storage } from '@markless/core';

let theme = storage('visitor-theme', 'light');

export default function Storage() @{
	<main data-page="visitor-storage">
		<button type="button" onClick={() => (theme = theme === 'light' ? 'dark' : 'light')}>
			{theme}
		</button>
	</main>
}
