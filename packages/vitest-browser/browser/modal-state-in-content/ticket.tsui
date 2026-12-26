import { modal } from '../../../headless/components/src/index.ts';

function seen(surface: HTMLElement | undefined): string {
	return surface === undefined ? 'missing' : (surface.getAttribute('data-surface') ?? 'other');
}

function joined(surface: HTMLElement | undefined, id: string): string {
	return [surface?.getAttribute('data-attached-by'), id].filter(Boolean).join(' ');
}

export default function Ticket({ id }: { readonly id: string }) @{
	const sheet = modal.state();

	<div
		data-ticket={id}
		attach={(node) => {
			node.setAttribute('data-attach-saw', seen(sheet.contentEl));
			sheet.contentEl?.setAttribute('data-attached-by', joined(sheet.contentEl, id));
		}}
	>
		<button
			type="button"
			data-press={id}
			onClick={(event) => event.currentTarget.setAttribute('data-press-saw', seen(sheet.contentEl))}
		>
			Read
		</button>
	</div>
}
