// Each source exercises TypeScript the type-erase pass removes or refuses; fixtures.json holds what @tsrx/yuku 0.8.0 `generate({ strip: true })` printed for it.
export type TypeEraseCase = {
	readonly name: string;
	readonly lang: 'ts' | 'tsx';
	readonly source: string;
};

export const TYPE_ERASE_CORPUS: readonly TypeEraseCase[] = [
	{
		name: 'annotations on bindings, parameters and returns',
		lang: 'ts',
		source: `let a: number = 1;
const b: string[] = [];
let c!: number;
function f<T, U extends T = T>(x: T, y?: string, ...rest: U[]): T {
  return x;
}
const g = <T,>(x: T): T => x;
const h = async (x: number): Promise<void> => {};
function* gen(): Generator<number> { yield 1; }
`,
	},
	{
		name: 'annotated destructuring and defaults',
		lang: 'ts',
		source: `const { a, b: [c] }: { a: number; b: number[] } = o;
function k({ x }: { x: number }, [y]: number[] = [], z: number = 1) {
  return x + y + z;
}
let [first]: [number] = [1];
`,
	},
	{
		name: 'type aliases interfaces and declare forms',
		lang: 'ts',
		source: `type A = { a: number };
interface B { b: string }
interface C extends B { c(): void }
declare const d: number;
declare let e: string;
declare function f(): void;
declare class G { g: number }
declare module 'h' { export const h: number; }
declare global { interface Window { x: number } }
declare namespace I { const i: number; }
declare enum J { K }
const kept = 1;
`,
	},
	{
		name: 'function overload signatures',
		lang: 'ts',
		source: `function over(a: string): string;
function over(a: number): number;
function over(a: any): any {
  return a;
}
export function exported(a: string): void;
export function exported(a: unknown) {}
`,
	},
	{
		name: 'expression wrappers',
		lang: 'ts',
		source: `const a = x as number;
const b = y satisfies object;
const c = z!;
const d = <string>w;
const e = fn<string>;
const f = (p as any).q;
const g = (<any>p).q;
const h = a!.b?.c!;
const i = () => ({}) as Record<string, number>;
const j = (x as unknown as string).length;
const k = obj!.method!();
`,
	},
	{
		name: 'type arguments on calls new and tagged templates',
		lang: 'ts',
		source: `const a = make<string>('x');
const b = new Map<string, number>();
const c = tag<number>\`t\${1}\`;
const d = obj.method<A, B>(1, 2);
const e = make?.<string>();
`,
	},
	{
		name: 'class members and modifiers',
		lang: 'ts',
		source: `class Point<T> extends Base<T> implements Shape, Other<T> {
  public x: number = 0;
  private readonly y: number;
  protected z?: string;
  declare w: number;
  static s: number = 1;
  override o = 2;
  definite!: string;
  [key: string]: unknown;
  accessor v: number = 3;
  constructor(y: number) {
    super();
    this.y = y;
  }
  public get length(): number {
    return this.x;
  }
  private set length(value: number) {}
  method?(): void;
  overloaded(a: string): void;
  overloaded(a: unknown) {}
  static create<T>(this: void, value: T): Point<T> {
    return new Point(1);
  }
}
`,
	},
	{
		name: 'abstract classes',
		lang: 'ts',
		source: `abstract class Shape {
  abstract area(): number;
  abstract name: string;
  abstract accessor size: number;
  describe(): string {
    return 'shape';
  }
}
export abstract class Exported {}
declare abstract class Ambient {}
`,
	},
	{
		name: 'this parameter',
		lang: 'ts',
		source: `function withThis(this: Window, a: number) {
  return a;
}
function onlyThis(this: void) {}
const method = { run(this: unknown, b: string) { return b; } };
`,
	},
	{
		name: 'decorators',
		lang: 'ts',
		source: `@sealed
class Decorated {
  @observable value = 1;
  @log
  method(@inject() service: unknown) {}
}
`,
	},
	{
		name: 'type-only imports',
		lang: 'ts',
		source: `import type Default from 'a';
import type { Named } from 'b';
import type * as Space from 'c';
import { type OnlyType } from 'd';
import { type Mixed, Value } from 'e';
import Def, { type Another } from 'f';
import {} from 'g';
import 'h';
import { UsedAsType } from 'i';
import * as ns from 'j';
let x: UsedAsType;
console.log(Value, Def, ns);
`,
	},
	{
		name: 'type-only exports',
		lang: 'ts',
		source: `const value = 1;
type Hidden = number;
export type { Hidden };
export { type Hidden as Alias, value };
export { type Hidden as OnlyType };
export type Exported = string;
export interface Shape {}
export declare const ambient: number;
export default interface DefaultShape {}
export * from 'a';
export type * from 'b';
export type * as types from 'c';
export {};
export { value as renamed } from 'd';
export { type T } from 'e';
`,
	},
	{
		name: 'default exports that strip to nothing or stay',
		lang: 'ts',
		source: `export default function defaulted<T>(x: T): T {
  return x;
}
`,
	},
	{
		name: 'export as namespace',
		lang: 'ts',
		source: `export const a = 1;
export as namespace Lib;
`,
	},
	{
		name: 'import type equals',
		lang: 'ts',
		source: `import type Lib = require('lib');
const kept = 1;
`,
	},
	{
		name: 'refused enum',
		lang: 'ts',
		source: `enum Color { Red, Green }
const kept = Color.Red;
`,
	},
	{
		name: 'refused const enum',
		lang: 'ts',
		source: `const enum Size { Small = 1 }
`,
	},
	{
		name: 'refused namespace',
		lang: 'ts',
		source: `namespace Space { export const a = 1; }
`,
	},
	{
		name: 'refused module block',
		lang: 'ts',
		source: `module Legacy { export const a = 1; }
`,
	},
	{
		name: 'refused import equals require',
		lang: 'ts',
		source: `import fs = require('fs');
`,
	},
	{
		name: 'refused import equals entity',
		lang: 'ts',
		source: `import Alias = Space.Inner;
`,
	},
	{
		name: 'refused export equals',
		lang: 'ts',
		source: `const a = 1;
export = a;
`,
	},
	{
		name: 'refused parameter property',
		lang: 'ts',
		source: `class Holder {
  constructor(private readonly value: number, public other = 1) {}
}
`,
	},
	{
		name: 'generic type predicates and assertions in signatures',
		lang: 'ts',
		source: `function isString(x: unknown): x is string {
  return typeof x === 'string';
}
function assert(x: unknown): asserts x {}
function keys<T extends object, K extends keyof T>(o: T, k: K): T[K] {
  return o[k];
}
`,
	},
	{
		name: 'markless component script',
		lang: 'ts',
		source: `import type { Props } from './types';
import { shared } from '@markless/core';

type State = { count: number };

export function counter(props: Props & { start?: number }): number {
  const state = shared<State>({ count: props.start ?? 0 } satisfies State);
  const next = (state.count as number) + 1;
  return next!;
}
`,
	},
	{
		name: 'tsx with types',
		lang: 'tsx',
		source: `const el = <div title={label as string}>{(count satisfies number)!}</div>;
function View<T,>(props: { items: T[] }): JSX.Element {
  return <ul>{props.items.map((item: T) => <li>{String(item)}</li>)}</ul>;
}
`,
	},
	{
		name: 'plain javascript passes through',
		lang: 'ts',
		source: `const a = { b: 1, c: [1, 2] };
function f(x, y = 2, ...z) {
  return x + y + z.length;
}
class K extends Base {
  #p = 1;
  static { init(); }
  get q() { return this.#p; }
}
export default a;
`,
	},
];
