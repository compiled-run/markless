import { diffPanel } from '../lib/diff-panel.tsrx';
import SettingRow from './SettingRow.tsrx';
import SettingSection from './SettingSection.tsrx';
import SettingSelect from './SettingSelect.tsrx';
import SettingSwitch from './SettingSwitch.tsrx';

const LAYOUTS = [
	{ value: 'stacked', label: 'Stacked' },
	{ value: 'split', label: 'Split' },
];
const FILE_STATES = [
	{ value: 'expanded', label: 'Expanded' },
	{ value: 'collapsed', label: 'Collapsed' },
];

export default function SettingsDiffs() @{
	const diff = diffPanel();

	<SettingSection title="Diffs">
		<SettingRow
			id="diff-layout"
			title="Diff layout"
			text="Show diffs stacked or side by side. The toggle in the diff toolbar changes this too."
			isChanged={diff.layout !== 'stacked'}
			resetLabel="Reset diff layout to default"
			onReset={() => diff.setLayout('stacked')}
		>
			<SettingSelect label="Diff layout" value={diff.layout} choices={LAYOUTS} isNarrow={false} onPick={(next) => diff.setLayout(next)} />
		</SettingRow>
		<SettingRow
			id="hide-whitespace-changes"
			title="Hide whitespace changes"
			text="Set whether the diff panel ignores whitespace-only edits by default."
			isChanged={diff.whitespaceSetting !== 'hidden'}
			resetLabel="Reset diff whitespace changes to default"
			onReset={() => diff.setWhitespace('hidden')}
		>
			<SettingSwitch label="Hide whitespace changes by default" isOn={diff.whitespaceSetting === 'hidden'} onFlip={(isOn) => diff.setWhitespace(isOn ? 'hidden' : 'shown')} />
		</SettingRow>
		<SettingRow
			id="default-diff-file-state"
			title="Default diff file state"
			text="Start with files expanded or collapsed when opening diffs."
			isChanged={diff.files !== 'collapsed'}
			resetLabel="Reset default diff file state to default"
			onReset={() => diff.setFiles('collapsed')}
		>
			<SettingSelect label="Default diff file state" value={diff.files} choices={FILE_STATES} isNarrow={false} onPick={(next) => diff.setFiles(next)} />
		</SettingRow>
	</SettingSection>
}
