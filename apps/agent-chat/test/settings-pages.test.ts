import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedSettings, DEFAULT_SETTINGS, findSettings, SETTINGS_ENTRIES, settingsPage } from '../lib/settings-pages.ts';
import { needsModifier } from '../lib/send-key.ts';
import { shortTime, useTimeFormat } from '../lib/message-time.ts';

test('an address opens its settings page, an unknown name the first one, no name none', () => {
	assert.equal(settingsPage('diffs'), 'diffs');
	assert.equal(settingsPage('nowhere'), 'general');
	assert.equal(settingsPage(''), 'general');
	assert.equal(settingsPage(null), '');
});

test('the search finds by title, page and other words, the closest title first', () => {
	assert.deepEqual(findSettings('  '), []);
	assert.equal(findSettings('diff layout')[0]?.id, 'diff-layout');
	assert.equal(findSettings('24 hour')[0]?.id, 'time-format');
	assert.equal(findSettings('SEND')[0]?.id, 'send-shortcut');
	assert.equal(findSettings('diffs').length, 3);
	assert.deepEqual(findSettings('zebra'), []);
});

test('every entry can be found by its own title', () => {
	for (const entry of SETTINGS_ENTRIES) assert.equal(findSettings(entry.title)[0]?.id, entry.id);
});

test('what was changed is named in the order T3 names it', () => {
	assert.deepEqual(changedSettings(DEFAULT_SETTINGS), []);
	assert.deepEqual(changedSettings({ ...DEFAULT_SETTINGS, terminalClose: 'close', timeFormat: '24-hour' }), ['Time format', 'Terminal close confirmation']);
});

test('Enter asks for a modifier always, for several lines only, or never', () => {
	assert.equal(needsModifier('enter', 'a\nb'), false);
	assert.equal(needsModifier('mod-enter-multiline', 'a'), false);
	assert.equal(needsModifier('mod-enter-multiline', 'a\nb'), true);
	assert.equal(needsModifier('mod-enter', 'a'), true);
	assert.equal(needsModifier('something else', 'a\nb'), false);
});

test('times follow the picked format', () => {
	const afternoon = new Date(2026, 0, 2, 15, 4);
	assert.equal(useTimeFormat('24-hour'), true);
	assert.match(shortTime(afternoon), /15:04/);
	assert.equal(useTimeFormat('24-hour'), false);
	useTimeFormat('12-hour');
	assert.match(shortTime(afternoon), /3:04/);
	useTimeFormat('locale');
});
