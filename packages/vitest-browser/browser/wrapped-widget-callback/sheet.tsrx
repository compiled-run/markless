import { Dialog, type DialogProps } from './dialog.tsrx';

export function Sheet({ open, onChange, children }: DialogProps) @{
	<Dialog open={open} onChange={onChange}>{children}</Dialog>
}
