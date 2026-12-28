import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

// Hermes runs no class syntax, so a script built for Android carries its classes as functions and prototypes with the
// web's meaning; JavaScriptCore runs classes, so a script built for iOS keeps them as written.

const files: Record<string, string> = {
	'app/shapes.ts': `export class AppError extends Error {
	constructor(message: string, options?: { cause?: unknown }) {
		super(message, options);
		this.name = 'AppError';
	}
}
export function errorFacts(): string {
	const error = new AppError('broke', { cause: 'wire' });
	return [error instanceof AppError, error instanceof Error, error.name, error.message, String(error.cause), typeof error.stack, Object.prototype.toString.call(error)].join(',');
}

class Animal {
	sound: string;
	constructor(sound: string) {
		this.sound = sound;
	}
	speak() { return 'animal ' + this.sound; }
	static make() { return 'made'; }
}
class Dog extends Animal {
	speak() { return 'dog > ' + super.speak(); }
	static make() { return 'dog ' + super.make(); }
}
class Puppy extends Dog {}
export function inheritance(): string {
	const puppy = new Puppy('yip');
	return [puppy.speak(), Puppy.make(), puppy instanceof Animal, Object.getPrototypeOf(Puppy) === Dog].join(',');
}

class Base {
	a = 1;
	b = this.a + 1;
}
class Child extends Base {
	c = this.b + 1;
	d: number;
	constructor() {
		super();
		this.d = this.c + 1;
	}
	method() { return 'm'; }
}
export function fields(): string {
	const child = new Child();
	const own: string[] = [];
	for (const key in child) own.push(key);
	return [child.a, child.b, child.c, child.d, Object.keys(child).join('+'), own.join('+'), Object.keys(Child.prototype).length].join(',');
}

export function withoutNew(): string {
	try {
		(Base as unknown as () => void)();
		return 'called';
	} catch (error) {
		return (error as Error).name;
	}
}

const key = 'z';
class Keyed {
	get [key]() { return 'got'; }
	[key + 'm']() { return 'called'; }
	static [key] = 'static';
}
export function computed(): string {
	const keyed = new Keyed() as unknown as Record<string, unknown> & { zm(): string };
	return [keyed.z, keyed.zm(), (Keyed as unknown as Record<string, unknown>).z].join(',');
}

class Counter {
	#count = 0;
	increment() {
		this.#count = this.#count + 1;
		return this.#count;
	}
	#cache?: Map<string, number>;
	static owns(value: object) { return #count in value; }
	peek(other: Counter) { return other.#count; }
	memo() { return (this.#cache ??= new Map()); }
	bump() {
		this.#count += 10;
		return this.#count;
	}
}
export function privates(): string {
	const counter = new Counter();
	counter.increment();
	let foreign = 'read';
	try {
		counter.peek({} as Counter);
	} catch (error) {
		foreign = (error as Error).name;
	}
	return [counter.increment(), Counter.owns(counter), Counter.owns({}), foreign, Object.keys(counter).length, counter.memo() === counter.memo(), counter.bump()].join(',');
}

class Settings {
	static ready: string;
	static {
		this.ready = 'ready';
	}
}
const mixin = <T extends new (...args: never[]) => object>(Parent: T) =>
	class extends Parent {
		mixed() { return 'mixed'; }
	};
class Mixed extends mixin(Object) {}
class Stack extends Array<number> {}
export function others(): string {
	const stack = new Stack();
	stack.push(1, 2);
	return [Settings.ready, new Mixed().mixed(), stack.length, Array.isArray(stack), stack instanceof Stack].join(',');
}
`,
	'app/refused.ts': `class Secret {
	#hide() { return 1; }
	show() { return this.#hide(); }
}
export const secret = () => new Secret().show();
`,
	'app/stepped.ts': `class Steps {
	#n = 0;
	step() { return ++this.#n; }
}
export const stepped = () => new Steps().step();
`,
	'app/typed.ts': `class Price {
	declare note: string;
	label: string;
	constructor(amount: number);
	constructor(amount: string, currency: string);
	constructor(amount: number | string, currency = 'USD') {
		this.label = amount + ' ' + currency;
	}
	show(): string;
	show(prefix: string): string;
	show(prefix = '') { return prefix + this.label; }
}
class Sale extends Price {
	declare label: string;
	constructor(amount: number);
	constructor(amount: number, off: number);
	constructor(amount: number, off = 1) { super(amount - off); }
}
abstract class Shape {
	[extra: string]: unknown;
	abstract name: string;
	abstract area(): number;
	describe() { return this.name + ' ' + this.area(); }
}
class Square extends Shape {
	name = 'square';
	area() { return 4; }
}
class Tag {
	constructor(text: string);
	constructor(text: string, mark: string);
	constructor(private text: string, readonly mark = '#') {}
	read() { return this.mark + this.text; }
}
export function typed(): string {
	return [new Tag('new').read(), new Price(3).show('$'), new Price('4', 'EUR').show(), 'note' in new Price(1), new Sale(5).show(), new Square().describe()].join(',');
}
`,
};
const readModule = (specifier: string) => {
	const filename = `app/${specifier.replace('./', '')}`;
	return filename in files ? { filename, source: files[filename]! } : undefined;
};
const build = (body: string, imports: string, target?: 'ios' | 'android') =>
	compileNativeComponent({
		filename: 'app/App.tsui',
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
const ALL = "text = [errorFacts(), inheritance(), fields(), withoutNew(), computed(), privates(), others()].join('|');";
const NAMES = "import { errorFacts, inheritance, fields, withoutNew, computed, privates, others } from './shapes.ts';";
const EXPECTED = [
	'true,true,AppError,broke,wire,string,[object Error]',
	'dog > animal yip,dog made,true,true',
	'1,2,3,4,a+b+c+d,a+b+c+d,0',
	'TypeError',
	'got,called,static',
	'2,true,false,TypeError,0,true,12',
	'ready,mixed,2,true,true',
].join('|');

describe('classes in a phone script', () => {
	it('lowers them for Android with the web meaning: Error subclasses, super, statics, fields, privates, computed keys', async () => {
		const built = await build(ALL, NAMES, 'android');
		expect(built.diagnostics).toEqual([]);
		const source = built.payload!.script!.source;
		expect(source).not.toMatch(/\bclass\s+AppError/);
		expect(textsAfterTap(built)).toEqual([EXPECTED]);
	});

	it('lowers them for a build that serves both phones, as Android needs', async () => {
		const built = await build(ALL, NAMES);
		expect(built.diagnostics).toEqual([]);
		expect(built.payload!.script!.source).not.toMatch(/\bclass\s+AppError/);
		expect(textsAfterTap(built)).toEqual([EXPECTED]);
	});

	it('keeps them as written for iOS, whose JavaScriptCore runs classes', async () => {
		const built = await build(ALL, NAMES, 'ios');
		expect(built.diagnostics).toEqual([]);
		const source = built.payload!.script!.source;
		expect(source).toMatch(/\bclass\s+AppError\s+extends\s+Error/);
		expect(source).not.toContain('__base');
		expect(textsAfterTap(built)).toEqual([EXPECTED]);
	});

	it('leaves out the members only TypeScript reads: overloads, `declare` fields, abstract members and index signatures', async () => {
		for (const target of ['android', 'ios'] as const) {
			const built = await build('text = typed();', "import { typed } from './typed.ts';", target);
			expect(built.diagnostics).toEqual([]);
			expect(textsAfterTap(built)).toEqual(['#new,$3 USD,4 EUR,false,4 USD,square 4']);
		}
	});

	it('refuses by name, for Android only, a private method it does not lower', async () => {
		const android = await build('text = String(secret());', "import { secret } from './refused.ts';", 'android');
		expect(android.diagnostics.map((d) => d.message)).toEqual([
			expect.stringContaining('a private method or accessor, which the Android build cannot lower'),
		]);
		const ios = await build('text = String(secret());', "import { secret } from './refused.ts';", 'ios');
		expect(ios.diagnostics).toEqual([]);
		const stepped = await build('text = String(stepped());', "import { stepped } from './stepped.ts';", 'android');
		expect(stepped.diagnostics.map((d) => d.message)).toEqual([
			expect.stringContaining('a `++` or `--` on a private field, which the Android build cannot lower'),
		]);
	});
});
