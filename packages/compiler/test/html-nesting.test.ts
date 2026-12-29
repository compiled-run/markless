import { expect, test } from 'vitest';
import { brokenNesting, UNKNOWN_ELEMENT } from '../src/html-nesting.ts';

test.each([
	['li', 'li', 'list-item'],
	['li', 'span div p li', 'list-item'],
	['dd', 'dt', 'definition'],
	['div', 'p', 'paragraph'],
	['table', 'span p', 'paragraph'],
	['h2', 'h1', 'heading'],
	['a', 'div a', 'link'],
	['button', 'span button', 'button'],
	['form', 'div form', 'form'],
	['form', 'p form', 'form'],
	['form', 'tr tbody table form', 'form'],
	['tr', 'div', 'table-part'],
	['tr', 'table', 'table-part'],
	['td', 'tbody', 'table-part'],
	['col', 'table', 'table-part'],
	['div', 'tbody', 'in-table'],
	['form', 'tr', 'in-table'],
])('a browser does not keep <%s> in: %s', (tag, outers, rule) => {
	const written = outers.split(' ');
	expect(brokenNesting(tag, written)).toEqual({ outer: written.length - 1, rule });
});

test.each([
	['li', 'ul li'],
	['li', 'section li'],
	['dt', 'dl dd'],
	['span', 'p'],
	['div', 'button p'],
	['div', 'td table p'],
	['h2', 'span h1'],
	['a', 'td table a'],
	['form', 'template form'],
	['tr', 'tbody table'],
	['tr', 'template'],
	['template', 'tbody'],
	['script', 'table'],
	['constructor', 'div'],
])('a browser keeps <%s> in: %s', (tag, outers) => {
	expect(brokenNesting(tag, outers.split(' '))).toBeUndefined();
});

test('nothing is said about what stands beyond an element the build cannot name', () => {
	expect(brokenNesting('div', [UNKNOWN_ELEMENT, 'p'])).toBeUndefined();
	expect(brokenNesting('tr', [UNKNOWN_ELEMENT])).toBeUndefined();
	expect(brokenNesting('tr', [])).toBeUndefined();
});
