import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A page's app module installs the arm submit hold from this fact, so it must reach through every module the page composes.

const compile = (filename: string, source: string, imported?: Record<string, unknown>) =>
	compileTsrxModule({
		filename,
		source,
		symbols: [],
		...(imported && { importedModuleInterfaces: imported as never }),
	});

const armChild = `import { state } from '@markless/core';

export function Recheck() @{
	let open = state(false);

	<section>
		<button type="button" onClick={() => (open = true)}>Open</button>
		@if (open) {
			<form method="post" onSubmit={(event: SubmitEvent) => event.preventDefault()}>
				<button type="submit">Send</button>
			</form>
		}
	</section>
}

export function Plain() @{
	<button type="button" onClick={() => {}}>x</button>
}
`;

const page = (tag: string) => `import { ${tag} } from './child.tsrx';

export default function Page() @{
	<main><${tag} /></main>
}
`;

test('a module whose only submit record is in an @if arm says so, and so does every page composing it', async () => {
	const child = await compile('/w/src/child.tsrx', armChild);
	expect(child.moduleGraphInterface.submitRecords).toBe(true);
	const parent = await compile('/w/src/page.tsrx', page('Recheck'), {
		'./child.tsrx': child.moduleGraphInterface,
	});
	expect(parent.moduleGraphInterface.submitRecords).toBe(true);
	const grand = await compile(
		'/w/src/outer.tsrx',
		`import Page from './page.tsrx';\n\nexport default function Outer() @{\n\t<div><Page /></div>\n}\n`,
		{ './page.tsrx': parent.moduleGraphInterface },
	);
	expect(grand.moduleGraphInterface.submitRecords).toBe(true);
});

test('a page rendering only a sibling of the form component carries no fact', async () => {
	const child = await compile('/w/src/child.tsrx', armChild);
	const parent = await compile('/w/src/page.tsrx', page('Plain'), {
		'./child.tsrx': child.moduleGraphInterface,
	});
	expect(parent.moduleGraphInterface.submitRecords).toBeUndefined();
});
