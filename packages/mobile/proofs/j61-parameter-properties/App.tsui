import { state } from '@markless/core';
import { Animal, Dog } from '../lib/animals.ts';

export default function App() @{
	let sound = state('mew');
	let cat = state('none');
	let dog = state('none');
	<main>
		<h1>Parameter properties</h1>
		<p>Cat: {cat}</p>
		<p>Dog: {dog}</p>
		<button
			onClick={() => {
				const animal = new Animal(sound);
				cat = [animal.sound, animal.speak(), animal.early, Object.keys(animal).join('+')].join(' ');
				const rex = new Dog('rex', 'WOOF');
				dog = [rex.name, rex.sound, rex.speak(), rex.tail, Object.keys(rex).join('+')].join(' ');
			}}
		>
			Make animals
		</button>
	</main>
}
