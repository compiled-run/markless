import { trophies as cabinet } from './shared-direct-trophies.tsrx';

export function Shelf() @{
	<section>
		<h2>{cabinet.title}</h2>
		<b>{cabinet.won.length}</b>
		<button onClick={() => cabinet.award('gold')}>Award</button>
		<i>{cabinet./*SHARED_MEMBER*/title}</i>
	</section>
}
