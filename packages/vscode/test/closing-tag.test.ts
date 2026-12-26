import { expect, test } from 'vitest';
import { closingTagAt, inCode } from '../src/closing-tag.ts';

// `|` is the cursor, right after the `>` that was typed.
const at = (source: string) => {
	const offset = source.indexOf('|');
	return closingTagAt(source.slice(0, offset) + source.slice(offset + 1), offset);
};
const body = (inside: string) =>
	`export default function Page() @{\n\tlet n = state<number>(0);\n${inside}\n}\n`;

const closes: Record<string, [string, string]> = {
	'the only element': [body('\t<div>|'), '</div>'],
	'with attributes that hold > and quotes': [
		body(`\t<button title="a > b" onClick={() => n > 1 && (n = 2)}>|`),
		'</button>',
	],
	'a component': [body('\t<Card.Title>|'), '</Card.Title>'],
	'a component with type arguments': [body('\t<List<string> items={[]}>|'), '</List>'],
	'a fragment': [body('\t<>|'), '</>'],
	'in text': [body('\t<p>Pressed <b>| times</p>'), '</b>'],
	'the child of an element of its name': [body('\t<div>\n\t\t<div>|\n\t</div>'), '</div>'],
	'before a closed sibling': [body('\t<main>\n\t\t<p>|\n\t\t<p>two</p>\n\t</main>'), '</p>'],
	'in an @if': [body('\t<main>\n\t\t@if (n > 1) {\n\t\t\t<p>|\n\t\t}\n\t</main>'), '</p>'],
	'in an @else on one line': [
		body('\t<main>@if (n > 1) { <b>a</b> } @else { <i>| }</main>'),
		'</i>',
	],
	'in an @for': [
		body('\t<ul>\n\t\t@for (const item of items; key item.id) {\n\t\t\t<li>|\n\t\t}\n\t</ul>'),
		'</li>',
	],
	'in a @catch': [body('\t@try { <A /> } @catch (error) { <p>| }'), '</p>'],
	'a second element of a block on one line': [body('\t@if (n) { <b>a</b><i>| }'), '</i>'],
	'in an arrow function': ['const row = (n: number) => <li>|;\n', '</li>'],
	'in a prop': [body('\t<Card title={<b>|} />'), '</b>'],
	'in an object': ['const x = { a: <b>| };\n', '</b>'],
	'in both ends of a conditional': [body('\t<p>{n ? <b>one</b> : <i>|}</p>'), '</i>'],
	'after an apostrophe in text': [body(`\t<p>Don't</p>\n\t<div>|`), '</div>'],
	'after a comment, a template and a regex with tags in them': [
		body('\t// <a>\n\tconst t = `<b>${`<i>`}`;\n\tconst r = /<u>"/;\n\t<div>|'),
		'</div>',
	],
	'after an address in text': [body('\t<p>https://markless.dev</p>\n\t<div>|'), '</div>'],
	'above a style block': [body('\t<div>|\n\t<style>p > b { color: red; }</style>'), '</div>'],
	'a style above another one': [
		`${body('\t<style>|')}${body('\t<style>a {}</style>')}`,
		'</style>',
	],
	'a name with $': [body('\t<$Foo>|'), '</$Foo>'],
};
for (const [name, [source, expected]] of Object.entries(closes))
	test(`closes ${name}`, () => expect(at(source)).toBe(expected));

const leaves: Record<string, string> = {
	'an element that is closed': body('\t<div>|</div>'),
	'an element that is closed on a later line': body('\t<div>|\n\t\t<p>a</p>\n\t</div>'),
	'an element of its name in a closed one': body('\t<div>\n\t\t<div>|\n\t\t</div>\n\t</div>'),
	'a void element': body('\t<input type="text">|'),
	'a self-closing tag': body('\t<Card />|'),
	'a closing tag': body('\t<div></div>|'),
	'a comparison': body('\tif (n >| 1) n = 0;'),
	'a comparison of two values': body('\tconst ok = a < b && c >| d;'),
	'a comparison in a prop': body('\t<p hidden={n >|}></p>'),
	'an arrow': 'const f = () =>|',
	'type arguments of a call': body('\tlet names = state<string>|'),
	'type arguments of a type': 'let names: Array<string>|',
	'type arguments of a type in parameters': 'function f(names: Array<string>|',
	'a generic function type': 'type F = <T>|(value: T) => T;',
	'a generic function annotation': 'let f: <T>|(value: T) => T;',
	'a generic arrow function': 'const f = <T,>|(value: T) => value;',
	'a constrained generic arrow function': 'const f = <T extends string>|(value: T) => value;',
	'a string': body(`\tconst s = '<div>|';`),
	'a template': body('\tconst s = `<div>|`;'),
	'a comment': body('\t// <div>|'),
	'a comment in elements': body('\t<main>\n\t\t// <div>|\n\t</main>'),
	'a closed style': body('\t<style>|\n\t\ta {}\n\t</style>'),
	'a selector in a style': body('\t<style>ul >| li {}</style>'),
};
for (const [name, source] of Object.entries(leaves))
	test(`leaves ${name}`, () => expect(at(source)).toBeUndefined());

const code: Record<string, string> = {
	'at the start': '',
	'in script': body('\tlet a = 1;\n\t|'),
	'after a string and a comment on the line': body(`\tlet a = 'x'; /* y */ |`),
	'after an apostrophe in text': body(`\t<p>Don't |</p>`),
	'after an address in text': body('\t<p>https://markless.dev |</p>'),
	'after a style': body('\t<main>\n\t\t<style>a {}</style>\n\t\t|\n\t</main>'),
	'in the code of an attribute': body('\t<List row={(item) => |} />'),
	'in the code of a template': body('\tconst t = `${|}`;'),
	'on the line after an unfinished string': body(`\tlet a = 'x\n\t|`),
};
for (const [name, source] of Object.entries(code))
	test(`${name} is code`, () =>
		expect(inCode(source, Math.max(0, source.indexOf('|')))).toBe(true));

const text: Record<string, string> = {
	'a string': `import { state } from '|';`,
	'a string after an escaped quote': `const a = 'it\\'s |';`,
	'a template': body('\tconst t = `${1} |`;'),
	'a line comment': body('\t// it |'),
	'a comment of more lines': '/*\n * |\n */',
	'a comment in elements': body('\t<main>\n\t\t// |\n\t</main>'),
	'an attribute string': body('\t<p title="|"></p>'),
	'a tag': body('\t<p |></p>'),
	'a style': body('\t<style>\n\t\t|\n\t</style>'),
};
for (const [name, source] of Object.entries(text))
	test(`${name} is not code`, () => expect(inCode(source, source.indexOf('|'))).toBe(false));
