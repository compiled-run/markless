import { preferences } from '../lib/preferences.tsrx';
import SettingRow from './SettingRow.tsrx';
import SettingSection from './SettingSection.tsrx';
import SettingSelect from './SettingSelect.tsrx';
import SettingSwitch from './SettingSwitch.tsrx';

const TIME_FORMATS = [
	{ value: 'locale', label: 'System default' },
	{ value: '12-hour', label: '12-hour' },
	{ value: '24-hour', label: '24-hour' },
];

export default function SettingsGeneral() @{
	const prefs = preferences();

	<>
		<SettingSection title="Confirmations">
			<SettingRow
				id="terminal-close-confirmation"
				title="Terminal close confirmation"
				text="Ask before closing terminals and stopping their running processes."
				isChanged={prefs.terminalClose !== 'ask'}
				resetLabel="Reset terminal close confirmation to default"
				onReset={() => prefs.setTerminalClose('ask')}
			>
				<SettingSwitch label="Confirm terminal closing" isOn={prefs.terminalClose === 'ask'} onFlip={(isOn) => prefs.setTerminalClose(isOn ? 'ask' : 'close')} />
			</SettingRow>
		</SettingSection>
		<SettingSection title="Display">
			<SettingRow
				id="time-format"
				title="Time format"
				text="System default follows your browser or OS clock preference."
				isChanged={prefs.timeFormat !== 'locale'}
				resetLabel="Reset time format to default"
				onReset={() => prefs.setTimeFormat('locale')}
			>
				<SettingSelect label="Timestamp format" value={prefs.timeFormat} choices={TIME_FORMATS} isNarrow={false} onPick={(next) => prefs.setTimeFormat(next)} />
			</SettingRow>
		</SettingSection>
	</>
}
