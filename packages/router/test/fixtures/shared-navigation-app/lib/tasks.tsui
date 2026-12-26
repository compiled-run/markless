import { shared, state } from '@markless/core';

export const tasks = shared(() => {
	let rows = state<readonly { readonly id: string; readonly text: string; readonly urgent: boolean }[]>([]);
	return {
		rows,
		load() {
			rows = [{ id: 'a', text: 'first', urgent: true }, { id: 'b', text: 'second', urgent: false }];
		},
	};
});

function SendButton(props: { readonly onSend: () => void }) @{
	<button type="button" data-send onClick={() => props.onSend()}>send</button>
}

export function Tasks() @{
	const t = tasks();
	let open = state(true);
	let sent = state(0);
	<section data-tasks>
		<ul>
			@for (const task of t.rows; key task.id) {
				<li>
					@if (task.urgent) {
						<b>urgent</b>
					}
					{task.text}
				</li>
			}
		</ul>
		<button type="button" data-load onClick={() => t.load()}>load</button>
		<p>
			@if (open) {
				<i>open</i>
			} @else {
				<i>closed</i>
			}
		</p>
		@if (sent < 3) {
			<SendButton onSend={() => sent++} />
		}
		<output data-sent>{sent}</output>
		<button type="button" data-toggle onClick={() => (open = !open)}>toggle</button>
	</section>
}
