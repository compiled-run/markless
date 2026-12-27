import { expect, test } from 'vitest';
import { compileCacheKey } from '../src/compile-cache.ts';

const interfaceOf = (component: string) => ({
	render: { components: [{ name: component, props: ['label'] }] },
});

const inputWith = (interfaces: Record<string, unknown>) => ({
	filename: '/app/Page.tsui',
	moduleId: 'Page.tsui',
	source: '',
	symbols: [],
	importedModuleInterfaces: interfaces as never,
});

test('equal inputs give one key, whichever objects carry them and in whatever order they were linked', () => {
	const button = interfaceOf('Button');
	const first = compileCacheKey(inputWith({ './button.tsui': button, './card.tsui': interfaceOf('Card') }));
	const second = compileCacheKey(
		inputWith({ './card.tsui': interfaceOf('Card'), './button.tsui': interfaceOf('Button') }),
	);
	expect(first).not.toBeNull();
	expect(second).toBe(first);
	expect(compileCacheKey(inputWith({ './button.tsui': button, './card.tsui': interfaceOf('Card') }))).toBe(
		first,
	);
});

test('a child interface that differs gives a different key', () => {
	const key = (component: string) =>
		compileCacheKey(inputWith({ './button.tsui': interfaceOf(component) }));
	expect(key('Button')).not.toBe(key('Toggle'));
	expect(compileCacheKey(inputWith({}))).not.toBe(compileCacheKey({ ...inputWith({}), importedModuleInterfaces: undefined }));
	expect(compileCacheKey(inputWith({ './a.tsui': undefined }))).not.toBe(compileCacheKey(inputWith({})));
});
