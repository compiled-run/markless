import { state } from '@markless/core';

function joined() {
	let out = '';
	for (let i = 0; i < arguments.length; i++) out += String(arguments[i]);
	return out;
}

const counter = {
	label: 'args',
	count() {
		return this.label + ' ' + String(arguments.length);
	},
};

function lastOf() {
	const last = () => arguments[arguments.length - 1];
	return last();
}

export default function App() @{
	let joinedText = state('none');
	let countText = state('none');
	let lastText = state('none');
	<main>
		<h1>Arguments</h1>
		<p>Joined: {joinedText}</p>
		<p>Count: {countText}</p>
		<p>Last: {lastText}</p>
		<button
			onClick={() => {
				joinedText = joined(1, 'b', 3);
				countText = counter.count('x', 'y', 'z', 'w');
				lastText = lastOf('first', 'middle', 'final');
			}}
		>
			Read arguments
		</button>
	</main>
}
