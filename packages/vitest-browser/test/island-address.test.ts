import { expect, test } from 'vitest';
import { decodePaths, encodePaths } from '../src/island-address.ts';

test.each([
	['plain paths', ['/app/src/a.tsui', '/app/src/b.tsui']],
	['one, two and three letters more', ['/a', '/ab', '/abc']],
	[
		'spaces and letters outside Latin',
		['/my app/überblick.tsui', '/アプリ/ページ.tsui', '/🎈/a.tsui'],
	],
	[
		'characters an address gives a meaning',
		['/a?b/c&d=e#f%20g+h.tsui', '/[slug]/~~~>>>???.tsui'],
	],
])('island paths come back from a module address: %s', (_name, paths) => {
	const encoded = encodePaths(paths);
	expect(encoded).toMatch(/^[\w-]+$/);
	expect(decodePaths(encoded)).toEqual(paths);
});
