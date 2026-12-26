import { computed, state } from '@markless/core';

function Note({ revision, open }: { readonly revision: number; readonly open: boolean }) @{
	<section data-child>
		@if (open) {
			<>
				Child {revision}
				<input name="child" />
			</>
		}
	</section>
}

function Tag({ revision }: { readonly revision: number }) @{
	let presses = state(0);
	<button type="button" data-tag onClick={() => (presses = presses + 1)}>tag {revision} {presses}</button>
}

export default function Page() @{
	let revision = state(1);
	let who = state('');
	const saved = computed(async () => 'saved');

	<main>
		<button type="button" data-bump onClick={() => (revision = revision + 1)}>Bump</button>
		<button type="button" data-name onClick={() => (who = who ? '' : 'Ada')}>Name</button>
		<button type="button" data-both onClick={() => { who = who ? '' : 'Ada'; revision = revision + 1; }}>Both</button>
		<section data-many>
			@if (revision > 0) {
				<>
					{who}
					<input name="first" />
					{revision} of {who}
					<input name="second" />
					{who}
				</>
			}
		</section>
		<Note revision={revision} open={revision > 0} />
		<section data-tagged>
			@if (revision > 0) {
				<>
					Tagged {revision}
					<input name="tagged" />
					<Tag revision={revision} />
				</>
			}
		</section>
		<section data-loaded>
			@try {
				<div>
					<p>{saved}</p>
					@if (revision > 0) {
						<>
							Loaded {revision}
							<input name="loaded" />
						</>
					}
				</div>
			} @pending {
				<p>waiting</p>
			}
		</section>
	</main>
}
