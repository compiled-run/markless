import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

const files: Record<string, string> = {
	'app/animals.ts': `export class Animal {
	legs = 4;
	early = this.sound + '!';
	constructor(public sound: string, private readonly volume = 2) {}
	speak() { return this.sound.repeat(this.volume); }
}
export class Dog extends Animal {
	tail = this.name + ' tail';
	constructor(readonly name: string, sound: string) {
		const low = sound.toLowerCase();
		super(low, 1);
		this.name = this.name.toUpperCase();
	}
}
export function animals(): string {
	const cat = new Animal('mew');
	const dog = new Dog('rex', 'WOOF');
	return [cat.sound, cat.speak(), cat.legs, cat.early, Object.keys(cat).join('+'), dog.name, dog.sound, dog.speak(), dog.tail, Object.keys(dog).join('+')].join(',');
}
`,
	'app/refused.ts': `class Base {
	constructor(readonly tag?: string) {}
}
class Late extends Base {
	constructor(public label: string) {
		if (label) super(label);
		else super();
	}
}
export const late = () => new Late('x').label;
`,
};
const readModule = (specifier: string) => {
	const filename = `app/${specifier.replace('./', '')}`;
	return filename in files ? { filename, source: files[filename]! } : undefined;
};
const build = (body: string, imports: string, target?: 'ios' | 'android') =>
	compileNativeComponent({
		filename: 'app/App.tsrx',
		source: `import { state } from '@markless/core';
${imports}
export default function App() @{
	let text = state('none');
	<button onClick={() => { ${body} }}>{text}</button>
}
`,
		readModule,
		...(target ? { target } : {}),
	});
const textsAfterTap = (built: Awaited<ReturnType<typeof build>>) => {
	const runtime = createNativeRuntime(built.payload!, new Map(), {}, undefined, undefined, nodeScriptHost());
	return runtime
		.dispatch({ event: 'activate', host: built.payload!.events[0]!.host })
		.flatMap((entry) => (entry.op === 'text' ? [entry.value] : []));
};
// What the web's TypeScript transform gives: the parameter's field is declared first and assigned after the class's own fields run.
const EXPECTED = 'mew,mewmew,4,undefined!,sound+volume+legs+early,REX,woof,woof,undefined tail,sound+volume+legs+early+name+tail';

describe('TypeScript parameter properties in a phone script', () => {
	for (const target of ['ios', 'android', undefined] as const)
		it(`sets the field at the start of the constructor, after a derived class's super(), for ${target ?? 'both phones'}`, async () => {
			const built = await build('text = animals();', "import { animals } from './animals.ts';", target);
			expect(built.diagnostics).toEqual([]);
			expect(textsAfterTap(built)).toEqual([EXPECTED]);
		});

	it('refuses by name, on both phones, a derived constructor whose super() is inside another statement', async () => {
		for (const target of ['ios', 'android'] as const) {
			const built = await build('text = late();', "import { late } from './refused.ts';", target);
			expect(built.diagnostics.map((d) => d.message)).toEqual([
				expect.stringContaining('a parameter property in a derived class whose constructor calls `super(...)` inside another statement'),
			]);
		}
	});
});
