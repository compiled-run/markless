import { computed, state } from '@markless/core';
import { isMacPlatform } from '@t3tools/shared/keybindings';
import { preferences } from '../lib/preferences.tsrx';
import SettingRow from './SettingRow.tsrx';
import SettingSection from './SettingSection.tsrx';
import SettingSelect from './SettingSelect.tsrx';

export default function SettingsChat() @{
	const prefs = preferences();
	const here = state({ modifier: '⌘' });
	const choices = computed(() => [
		{ value: 'enter', label: 'Enter' },
		{ value: 'mod-enter-multiline', label: `${here.modifier} + Enter for multiline prompts` },
		{ value: 'mod-enter', label: `${here.modifier} + Enter always` },
	]);

	<div attach={() => { if (!isMacPlatform(navigator.platform)) here.modifier = 'Ctrl'; }} class="contents">
		<SettingSection title="Composer">
			<SettingRow
				id="send-shortcut"
				title="Send shortcut"
				text="Choose when Enter sends a prompt or inserts a new line"
				isChanged={prefs.sendKey !== 'enter'}
				resetLabel="Reset send shortcut to default"
				onReset={() => prefs.setSendKey('enter')}
			>
				<SettingSelect label="Send shortcut" value={prefs.sendKey} choices={choices} isNarrow={true} onPick={(next) => prefs.setSendKey(next)} />
			</SettingRow>
		</SettingSection>
	</div>
}
