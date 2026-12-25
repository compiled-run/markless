import { toggle } from '@markless/ui';

export default function SettingSwitch({ label, isOn, onFlip }: { readonly label: string; readonly isOn: boolean; readonly onFlip: (isOn: boolean) => void }) @{
	<toggle.root checked={isOn} onChange={(next: boolean) => onFlip(next)} class="flex">
		<toggle.trigger aria-label={label} class="setting-switch">
			<toggle.thumb class="setting-thumb" />
		</toggle.trigger>
	</toggle.root>
}
