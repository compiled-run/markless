import { state } from '@markless/core';
import Counter from '../components/counter.tsrx';
import { ownerRendered } from '../owner-renders.ts';

export default function Stateful() @{
	const rendered = ownerRendered();
	let left = state(true);
	let middle = state(true);
	let right = state(true);
	<main data-rendered={rendered}>
		<button data-flip onClick={() => { left = !left; middle = !middle; right = !right; }}>flip</button>
		@if (left) { <section data-left><Counter label="left" /></section> }
		@if (middle) { <section data-middle><Counter label="middle" /></section> }
		@if (right) { <section data-right><Counter label="right" /></section> }
	</main>
}
