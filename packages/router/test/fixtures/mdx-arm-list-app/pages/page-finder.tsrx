import { state } from '@markless/core';
import Finder from '../components/finder.tsrx';

export default function Page() @{
	let count = state(901);
	<main>
		<h1>{count === 1 ? 'one product' : 'many products'}</h1>
		<Finder />
		<Finder />
	</main>
}
