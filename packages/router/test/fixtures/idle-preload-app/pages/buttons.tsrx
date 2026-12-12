import { state } from '@markless/core';
import { Reader1 } from '../src/reader1.tsrx';
import { Reader2 } from '../src/reader2.tsrx';
import { Reader3 } from '../src/reader3.tsrx';
import { Reader4 } from '../src/reader4.tsrx';
import { Reader5 } from '../src/reader5.tsrx';
import { Reader6 } from '../src/reader6.tsrx';
import { Reader7 } from '../src/reader7.tsrx';
import { Reader8 } from '../src/reader8.tsrx';
import { Reader9 } from '../src/reader9.tsrx';
import { Reader10 } from '../src/reader10.tsrx';
import { Reader11 } from '../src/reader11.tsrx';
import { Reader12 } from '../src/reader12.tsrx';
import { Reader13 } from '../src/reader13.tsrx';
import { Reader14 } from '../src/reader14.tsrx';
import { Reader15 } from '../src/reader15.tsrx';
import { Reader16 } from '../src/reader16.tsrx';

// Sixteen handlers: the page loads them through its symbol resolver's table, not a literal import.
export default function Buttons() @{
	let c1 = state(0);
	let c2 = state(0);
	let c3 = state(0);
	let c4 = state(0);
	let c5 = state(0);
	let c6 = state(0);
	let c7 = state(0);
	let c8 = state(0);
	let c9 = state(0);
	let c10 = state(0);
	let c11 = state(0);
	let c12 = state(0);
	let c13 = state(0);
	let c14 = state(0);
	let c15 = state(0);
	let c16 = state(0);

	<main>
		<button data-b1 onClick={() => c1++}>{'Button 1'}</button>
		<button data-b2 onClick={() => c2++}>{'Button 2'}</button>
		<button data-b3 onClick={() => c3++}>{'Button 3'}</button>
		<button data-b4 onClick={() => c4++}>{'Button 4'}</button>
		<button data-b5 onClick={() => c5++}>{'Button 5'}</button>
		<button data-b6 onClick={() => c6++}>{'Button 6'}</button>
		<button data-b7 onClick={() => c7++}>{'Button 7'}</button>
		<button data-b8 onClick={() => c8++}>{'Button 8'}</button>
		<button data-b9 onClick={() => c9++}>{'Button 9'}</button>
		<button data-b10 onClick={() => c10++}>{'Button 10'}</button>
		<button data-b11 onClick={() => c11++}>{'Button 11'}</button>
		<button data-b12 onClick={() => c12++}>{'Button 12'}</button>
		<button data-b13 onClick={() => c13++}>{'Button 13'}</button>
		<button data-b14 onClick={() => c14++}>{'Button 14'}</button>
		<button data-b15 onClick={() => c15++}>{'Button 15'}</button>
		<button data-b16 onClick={() => c16++}>{'Button 16'}</button>
		<Reader1 value={c1} />
		<Reader2 value={c2} />
		<Reader3 value={c3} />
		<Reader4 value={c4} />
		<Reader5 value={c5} />
		<Reader6 value={c6} />
		<Reader7 value={c7} />
		<Reader8 value={c8} />
		<Reader9 value={c9} />
		<Reader10 value={c10} />
		<Reader11 value={c11} />
		<Reader12 value={c12} />
		<Reader13 value={c13} />
		<Reader14 value={c14} />
		<Reader15 value={c15} />
		<Reader16 value={c16} />
	</main>;
}
