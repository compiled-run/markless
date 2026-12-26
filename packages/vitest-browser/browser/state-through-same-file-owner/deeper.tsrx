import { Confirm } from './panel.tsrx';

export function Ask({ open, id, onClose }: { readonly open: boolean; readonly id: string; readonly onClose: () => void }) @{
	<div><Confirm open={open} id={id} onClose={onClose} /></div>
}
