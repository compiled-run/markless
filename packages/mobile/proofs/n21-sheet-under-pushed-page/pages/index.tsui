import { state } from '@markless/core';
import { native, platform } from '@markless/device';
import { navigate } from '@markless/router';

export default function Stall() @{
	let picking = state(false);
	let fruit = state('Pick one');
	<main>
		<title>Stall</title>
		<h1>Fruit stall</h1>
		<button onClick={() => (picking = true)}>Choose fruit</button>
		@if (!platform.web) {
			<native.sheet open={picking} onChange={(open) => (picking = open)} snapPoints={[0.5]}>
				<p>Chosen {fruit}</p>
				<button
					onClick={() => {
						fruit = 'Plum';
						navigate('/plum');
					}}
				>
					Read about plums
				</button>
				<a href="/pear">Read about pears</a>
			</native.sheet>
		} @else {
			<p>On the web, fruit open in a drawer</p>
		}
	</main>
}
