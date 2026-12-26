import { state } from '@markless/core';

type Label = { readonly label: string; readonly note?: string };

export function Text({ label, note = 'none' }: Label) @{
	<i data-text title={label}>{label} {note}</i>
}

export function Whole(props: Label) @{
	<i data-text title={props.label}>{props.label} {props.note ?? 'none'}</i>
}

export function Arm({ label, note = 'none' }: Label) @{
	let open = state(true);
	<section>
		@if (open) {
			<i data-text title={label}>{label} {note}</i>
		}
	</section>
}

export function Decided({ label, note = 'none' }: Label) @{
	<section>
		@if (label === 'Ann') {
			<i data-text title={label}>{label} {note}</i>
		} @else {
			<i data-text title={label}>{label} {note}</i>
		}
	</section>
}

export function Listed({ label, note = 'none' }: Label) @{
	<section>
		@for (const part of [label]; key 'only') {
			<i data-text title={part}>{part} {note}</i>
		}
	</section>
}

export function ToText(props: Label) @{
	<Text {...props} />
}

export function RestToText({ note, ...rest }: Label) @{
	<Text {...rest} note={note} />
}

export function ToWhole(props: Label) @{
	<Whole {...props} />
}

export function ToArm(props: Label) @{
	<Arm {...props} />
}

export function ToDecided(props: Label) @{
	<Decided {...props} />
}

export function ToListed(props: Label) @{
	<Listed {...props} />
}

export function Twice(props: Label) @{
	<ToText {...props} />
}

export function Overridden(props: Label) @{
	<Text {...props} note="own" />
}

export function ReopenedArm({ label, note = 'none' }: Label) @{
	let open = state(true);
	<section data-flip onClick={() => (open = !open)}>
		@if (open) {
			<Whole label={label} note={note} />
		}
	</section>
}

export function ToReopenedArm(props: Label) @{
	<ReopenedArm {...props} />
}
