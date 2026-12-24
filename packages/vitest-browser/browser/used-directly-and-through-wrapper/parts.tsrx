import { computed, state } from '@markless/core';

type Label = { readonly label: string };

export function Badge({ tone }: { readonly tone: string }) @{
	let presses = state(0);
	<i data-badge onClick={() => presses++}>{tone} {presses}</i>
}

export function Opener({ label }: Label) @{
	let open = state(false);
	<section>
		<u data-flip onClick={() => (open = !open)}>flip</u>
		@if (open) {
			<Badge tone={label} />
		}
	</section>
}

export function Handing({ label }: Label) @{
	<Opener label={label} />
}

export function Between({ label }: Label) @{
	<Opener label={label} />
}

export function Outer({ title }: { readonly title: string }) @{
	<Between label={title} />
}

export function Loader({ label }: Label) @{
	let turn = state(0);
	const loaded = computed(async () => {
		const asked = turn;
		await new Promise((done) => setTimeout(done, 5));
		return asked;
	});
	<section>
		<u data-flip onClick={() => turn++}>load</u>
		@try {
			<p>{loaded} <Badge tone={label} /></p>
		} @pending {
			<b>loading</b>
		} @catch {
			<b>failed</b>
		}
	</section>
}

export function HandingLoader({ label }: Label) @{
	<Loader label={label} />
}

export function Tree({ label, depth }: { readonly label: string; readonly depth: number }) @{
	let open = state(false);
	<section>
		@if (depth > 0) {
			<Tree label={label} depth={depth - 1} />
		} @else {
			<div>
				<u data-flip onClick={() => (open = !open)}>flip</u>
				@if (open) {
					<Badge tone={label} />
				}
			</div>
		}
	</section>
}
