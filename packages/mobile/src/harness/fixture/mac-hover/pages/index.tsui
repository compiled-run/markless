import { state } from '@markless/core';

export default function Hover() @{
	let clicks = state(0);
	<main class="page">
		<style>
			.page {
				display: flex;
				flex-direction: column;
				gap: 16px;
				padding: 24px;
				font-family: system-ui;
			}
			.pointer {
				margin: 0;
				padding: 12px 16px;
				border-radius: 8px;
				background: rgb(253, 230, 138);
			}
			@media (hover: hover) and (pointer: fine) {
				.pointer {
					background: rgb(191, 219, 254);
				}
			}
			.cards {
				display: flex;
				flex-wrap: wrap;
				gap: 12px;
				margin: 0;
				padding: 0;
				list-style: none;
			}
			.card {
				width: 180px;
				padding: 20px;
				border: 2px solid rgb(212, 212, 216);
				border-radius: 12px;
				background: rgb(255, 255, 255);
			}
			button.card {
				font: inherit;
				text-align: start;
				color: inherit;
			}
			.card:hover {
				border-color: rgb(37, 99, 235);
				background: rgb(239, 246, 255);
			}
			@media (min-width: 700px) {
				.page {
					padding: 48px;
				}
			}
		</style>
		<p class="pointer">Blue when the pointer is fine and hovers, yellow for a finger</p>
		<ul class="cards">
			<li>
				<button class="card" onClick={() => clicks++}>First, clicked {clicks} times</button>
			</li>
			<li class="card">Second</li>
			<li class="card">Third</li>
		</ul>
	</main>
}
