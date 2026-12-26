import { state } from '@markless/core';

export default function Row({ title }: { readonly title: string }) @{
	let note = state('');
	async function send() {
		note = 'sending';
		await fetch('/');
		note = 'sent';
	}
	<li>
		{title}
		<button type="button" onClick={send}>Send {title}</button>
		<span>{note}</span>
	</li>
}
