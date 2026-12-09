import { element, state } from '@markless/core';

const ROWS = [
	'Row 1',
	'Row 2',
	'Row 3',
	'Row 4',
	'Row 5',
	'Row 6',
	'Row 7',
	'Row 8',
	'Row 9',
	'Row 10',
	'Row 11',
	'Row 12',
	'Row 13',
	'Row 14',
	'Row 15',
	'Row 16',
	'Row 17',
	'Row 18',
	'Row 19',
	'Row 20',
	'Row 21',
	'Row 22',
	'Row 23',
	'Row 24',
	'Row 25',
	'Row 26',
	'Row 27',
	'Row 28',
	'Row 29',
	'Row 30',
];

export default function App() @{
	const end = element<HTMLParagraphElement>();
	let scrolled = state('no');
	<main class="page">
		<style>
			.page {
				padding: 16px;
			}
			.scrolled {
				margin: 0 0 8px;
				height: 28px;
				font-size: 18px;
			}
			.go {
				display: block;
				margin-bottom: 12px;
				padding: 8px 16px;
				border: 2px solid #1d1b16;
				border-radius: 12px;
				background: #ffd166;
				font-family: inherit;
				font-size: 18px;
				color: #1d1b16;
			}
			.box {
				height: 360px;
				overflow-y: auto;
				border: 2px solid #1d1b16;
			}
			.row {
				margin: 0;
				padding: 0 12px;
				height: 44px;
				font-size: 18px;
			}
		</style>
		<p class="scrolled">{`Scrolled ${scrolled}`}</p>
		<button class="go" onClick={() => end.scrollIntoView()}>Scroll to end</button>
		<button class="go" onClick={() => (scrolled = 'no')}>Reset</button>
		<div class="box" onScroll={() => (scrolled = 'yes')}>
			@for (const row of ROWS; key row) {
				<p class="row">{row}</p>
			}
			<p class="row" el={end}>Last row</p>
		</div>
	</main>
}
