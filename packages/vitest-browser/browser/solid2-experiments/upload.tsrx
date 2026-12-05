export function Upload({ tab, onUpload }: { tab: string; onUpload: (tab: string) => void }) @{
	<button type="button" data-upload onClick={() => onUpload(tab)}>Upload to {tab}</button>
}
