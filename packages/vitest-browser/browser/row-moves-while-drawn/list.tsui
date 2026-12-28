import { computed, state } from '@markless/core';

type Step = { readonly id: string; readonly name: string };

function Shown({ name }: { name: string }) @{
	const label = computed(() => `Step ${name}`);

	<b data-shown>{label}</b>
}

export default function ListPage({ turns = 0, pause = 0 }: { turns?: number; pause?: number }) @{
	let steps = state<Step[]>([]);
	const start = async () => {
		steps = [{ id: 'a', name: 'one' }];
		for (let turn = 0; turn < turns; turn++) await null;
		if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause));
		steps = [{ id: 'a', name: 'two' }];
	};

	<main>
		<ul>
			@for (const step of steps; key step.id) {
				<li data-step>
					<Shown name={step.name} />
				</li>
			}
		</ul>
		<button type="button" data-start onClick={start}>Start</button>
		<button type="button" data-add onClick={() => { steps = [...steps, { id: 'b', name: 'three' }]; }}>Add</button>
	</main>
}
