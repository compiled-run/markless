import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import type { ProviderOptionDescriptor, ServerProvider } from '@t3tools/contracts';
import { effortView, optionsFor, withOptionSet } from '../lib/effort.ts';
import {
	changedModel,
	chosenModel,
	FAVORITES,
	highlightedKey,
	type ModelCatalog,
	modelCatalog,
	nextKey,
	openingView,
	pickerItems,
	railItems,
} from '../lib/models.ts';

const effort: ProviderOptionDescriptor = {
	id: 'effort',
	label: 'Effort',
	type: 'select',
	options: [
		{ id: 'low', label: 'Low' },
		{ id: 'high', label: 'High', isDefault: true },
		{ id: 'ultrathink', label: 'Ultrathink' },
	],
	promptInjectedValues: ['ultrathink'],
};
const fast: ProviderOptionDescriptor = { id: 'fastMode', label: 'Fast mode', type: 'boolean' };

function provider(
	id: string,
	fields: Partial<ServerProvider>,
	models: readonly Record<string, unknown>[],
): ServerProvider {
	return {
		instanceId: id,
		driver: id,
		enabled: true,
		installed: true,
		version: null,
		status: 'ready',
		auth: { status: 'authenticated' },
		checkedAt: '',
		slashCommands: [],
		skills: [],
		models: models.map((model) => ({ isCustom: false, capabilities: null, ...model })),
		...fields,
	} as unknown as ServerProvider;
}

const catalog: ModelCatalog = modelCatalog(
	[
		provider('broken', { status: 'error', message: 'Not found' }, [{ slug: 'b1', name: 'B1' }]),
		provider('one', {}, [
			{ slug: 'old', name: 'Old', isLegacy: true },
			{ slug: 'new', name: 'New', capabilities: { optionDescriptors: [effort, fast] } },
			{ slug: 'main', name: 'Main', isDefault: true },
		]),
		provider(
			'many',
			{ subProviders: [{ name: 'Acme' }, { name: 'Gone', unavailableReason: 'Signed out' }] },
			[{ slug: 'a', name: 'Acme Ant', subProvider: 'Acme' }],
		),
	],
	null,
);
const list = (input: Partial<Parameters<typeof pickerItems>[0]>) =>
	pickerItems({ catalog, tab: 'one', query: '', open: [], choice: null, lockedTo: '', ...input });
const labels = (input: Partial<Parameters<typeof pickerItems>[0]>) =>
	list(input).map((item) => item.label);

test('a new thread starts with the first usable agent and its default model', () => {
	deepEqual(chosenModel({}, 'new:x', null, catalog), {
		instanceId: 'one',
		model: 'main',
		options: [],
	});
});

test('an agent that cannot run is in the rail, disabled, and offers no models', () => {
	const [broken] = railItems(catalog, '');
	equal(broken?.disabled, true);
	equal(broken?.hint, 'Broken: Unavailable. Not found');
	deepEqual(labels({ tab: 'broken' }), []);
});

test('a started thread keeps its agent: the others go last, and search does not find their models', () => {
	deepEqual(
		railItems(catalog, 'many').map((item) => [item.id, item.disabled]),
		[
			['many', false],
			['broken', true],
			['one', true],
		],
	);
	deepEqual(labels({ query: 'main', lockedTo: 'many' }), []);
	deepEqual(labels({ query: 'main' }), ['Main']);
});

test('older models fold under Show more, and open when one of them is chosen', () => {
	deepEqual(labels({}), ['New', 'Main', 'Show more']);
	const choice = { instanceId: 'one', model: 'old', options: [] };
	const view = openingView(catalog, choice, '');
	equal(view.tab, 'one');
	deepEqual(labels({ open: view.open, choice }), ['New', 'Main', 'Old', 'Show less']);
});

test('models of several backends sit under headings, and a signed-out one cannot be reached', () => {
	const items = list({ tab: 'many' });
	deepEqual(
		items.map((item) => [item.label, item.note, item.disabled]),
		[
			['Acme', '1 model', false],
			['Gone', 'Signed out', true],
		],
	);
	equal(nextKey(items, items[0]!.key, 1), items[0]!.key);
	deepEqual(labels({ tab: 'many', open: [items[0]!.key] }), ['Acme', 'Ant', 'Gone']);
});

test('favorites open first unless the thread is bound to an agent', () => {
	const starred = {
		...catalog,
		models: catalog.models.map((model) => ({ ...model, isFavorite: model.slug === 'old' })),
	};
	equal(openingView(starred, null, '').tab, FAVORITES);
	equal(
		openingView(starred, { instanceId: 'one', model: 'main', options: [] }, 'one').tab,
		'one',
	);
	deepEqual(
		pickerItems({
			catalog: starred,
			tab: 'one',
			query: '',
			open: [],
			choice: null,
			lockedTo: '',
		}).map((item) => item.label),
		['Old', 'New', 'Main'],
	);
});

test('arrows wrap, and the highlight falls back to the chosen model', () => {
	const items = list({ choice: { instanceId: 'one', model: 'main', options: [] } });
	equal(highlightedKey(items, 'gone'), 'one:main');
	equal(nextKey(items, items[0]!.key, -1), items.at(-1)!.key);
});

test('effort lists what a reader can pick, speed goes apart, and a change keeps the rest', () => {
	const view = effortView([effort, fast], []);
	deepEqual(
		view.effort?.choices.map((choice) => [choice.label, choice.isSelected]),
		[
			['Low', false],
			['High', true],
		],
	);
	equal(view.suffix, 'High');
	deepEqual(
		view.speed?.choices.map((choice) => choice.label),
		['Standard', 'Fast'],
	);
	const set = withOptionSet(
		[effort, fast],
		withOptionSet([effort, fast], [], 'effort', 'low'),
		'fastMode',
		'true',
	);
	const after = effortView([effort, fast], set);
	equal(after.suffix, 'Low');
	equal(after.isFast, true);
});

test('changing the model keeps only the options the new one takes', () => {
	const options = [
		{ id: 'effort', value: 'low' },
		{ id: 'other', value: 'x' },
	];
	deepEqual(optionsFor([effort], options), [{ id: 'effort', value: 'low' }]);
	deepEqual(
		changedModel(catalog, { instanceId: 'one', model: 'new', options }, 'one:main')?.options,
		[],
	);
});
