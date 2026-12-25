import { state } from '@markless/core';
import { copyText } from '../lib/copy-text.ts';
import CopyIcon from './CopyIcon.tsrx';

// T3's copy button: a check for a moment once the text is on the clipboard.
export default function CopyButton({ label, text }: { readonly label: string; readonly text: string }) @{
	let copied = state(false);

	<button
		type="button"
		aria-label={copied ? 'Copied' : label}
		title={copied ? 'Copied' : label}
		onClick={async () => {
			if (!(await copyText(text))) return;
			copied = true;
			setTimeout(() => (copied = false), 1200);
		}}
		class="small-button"
	>
		<CopyIcon copied={copied} />
	</button>
}
