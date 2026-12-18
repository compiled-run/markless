import { expect, test } from 'vitest';
import { transformTsrxModule } from '../src/transform.ts';

// Only a page with a submit record loads the hold for a submit pressed while its arm is still wiring.
const transform = (name: string, arm: string) =>
	transformTsrxModule({
		filename: `/workspace/app/src/${name}.tsrx`,
		source: `
import { state } from '@markless/core';

export default function App() @{
	let open = state(false);

	<main>
		<button type="button" onClick={() => open = !open}>Open</button>
		@if (open) { ${arm} }
	</main>
}
`,
		environment: 'client',
	});

test('a module with a submit record only inside an arm installs the hold in its client and resume modules', async () => {
	const output = await transform(
		'SubmitArm',
		'<form method="post" onSubmit={(event: SubmitEvent) => event.preventDefault()}><button type="submit">Send</button></form>',
	);
	expect(output.code).toContain('installMarklessArmSubmitHold();');
	expect(output.virtualModules.find((module) => module.type === 'resume')?.source).toContain(
		'installMarklessArmSubmitHold();',
	);
});

test('a module without a submit record never names the hold', async () => {
	const output = await transform('NoSubmit', '<p onClick={() => {}}>now</p>');
	expect(output.code).not.toContain('arm-submit-hold');
	for (const module of output.virtualModules) expect(module.source).not.toContain('arm-submit-hold');
});
