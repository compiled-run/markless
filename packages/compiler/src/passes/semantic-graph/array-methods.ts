// Imports nothing: files that import each other read these while they load.

// Array methods that hand each element, by reference, to the callback's first parameter.
export const ELEMENT_CALLBACK_METHODS = new Set([
	'every',
	'filter',
	'find',
	'findIndex',
	'findLast',
	'findLastIndex',
	'flatMap',
	'forEach',
	'map',
	'some',
]);
// Array methods that return one element of the array, by reference.
export const ELEMENT_RETURNING_METHODS = new Set(['at', 'find', 'findLast']);
// Array methods that return a new array holding the same element references.
export const COPYING_METHODS = new Set([
	'concat',
	'filter',
	'flat',
	'slice',
	'toReversed',
	'toSorted',
	'toSpliced',
	'with',
]);
