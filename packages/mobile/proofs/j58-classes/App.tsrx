import { state } from '@markless/core';

class NotFound extends Error {
	constructor(what: string, options?: { cause?: unknown }) {
		super(what + ' not found', options);
		this.name = 'NotFound';
	}
}

class Shape {
	sides = 0;
	label = 'shape';
	describe() {
		return this.label + ' with ' + this.sides;
	}
	static kind() {
		return 'plane';
	}
}

class Square extends Shape {
	sides = 4;
	label = 'square';
	describe() {
		return super.describe() + ' sides';
	}
	static kind() {
		return 'square ' + super.kind();
	}
}

const COUNT = 'count';

class Tally {
	#seen = 0;
	static ready = '';
	static {
		this.ready = 'ready';
	}
	add() {
		this.#seen = this.#seen + 1;
		return this;
	}
	get [COUNT]() {
		return this.#seen;
	}
}

function errorLine(what: string): string {
	try {
		throw new NotFound(what, { cause: 'gone' });
	} catch (error) {
		const failure = error as NotFound;
		return [failure instanceof NotFound, failure instanceof Error, failure.name, failure.message, String(failure.cause)].join(' ');
	}
}

export default function App() @{
	let missing = state('page');
	let failure = state('none');
	let shape = state('none');
	let tally = state('none');
	<main>
		<h1>Classes</h1>
		<p>Error: {failure}</p>
		<p>Shape: {shape}</p>
		<p>Tally: {tally}</p>
		<button
			onClick={() => {
				failure = errorLine(missing);
				shape = new Square().describe() + ', ' + Square.kind();
				tally = String(new Tally().add().add()[COUNT]) + ' ' + Tally.ready;
			}}
		>
			Use classes
		</button>
	</main>
}
