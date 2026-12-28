import { expect, test } from 'vitest';
import { transformTsrxModule } from '../src/transform.ts';

// A page drawn in the browser starts at idle only when its component draws an `onIdle`, arms included.
const clientCode = async (name: string, arm: string) =>
	(
		await transformTsrxModule({
			filename: `/workspace/app/src/${name}.tsui`,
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
		})
	).code;

test('a component with an onIdle host only inside an arm carries the idle wake', async () => {
	const code = await clientCode('IdleArm', '<p onIdle={() => {}}>later</p>');
	expect(code).toContain('@markless/web/fns/idle-trigger');
	expect(code).toContain('wakeAtIdle: startMarklessIdleWake,');
});

test('a component without one does not carry it for another component of its file', async () => {
	const { code } = await transformTsrxModule({
		filename: '/workspace/app/src/TwoParts.tsui',
		source: `
export function App() @{
	<main><button type="button" onClick={() => {}}>Now</button></main>
}

export function Later() @{
	<p onIdle={() => {}}>later</p>
}
`,
		environment: 'client',
	});
	expect(code).not.toContain('idle-trigger');
});

test('a module without an onIdle host never names the trigger', async () => {
	const code = await clientCode('NoIdle', '<p onClick={() => {}}>now</p>');
	expect(code).not.toContain('idle-trigger');
	expect(code).not.toContain('wakeAtIdle');
});

test('only the resume module of a page with an onIdle record hands the runtime the idle queue', async () => {
	const resume = async (name: string, arm: string) =>
		(
			await transformTsrxModule({
				filename: `/workspace/app/src/${name}.tsui`,
				source: `export default function App() @{
	<main><button type="button" onClick={() => {}}>Open</button>${arm}</main>
}
`,
				environment: 'client',
			})
		).virtualModules.find((module) => module.type === 'resume')?.source ?? '';
	expect(await resume('IdleResume', '<p onIdle={() => {}}>later</p>')).toContain(
		'installMarklessIdle();',
	);
	expect(await resume('PlainResume', '<p>now</p>')).not.toContain('idle-trigger');
});

test('a resume module installs the idle queue for an onIdle record only inside a streamed @try arm', async () => {
	const resume = (
		await transformTsrxModule({
			filename: '/workspace/app/src/StreamedIdle.tsui',
			source: `import { computed } from '@markless/core';

export default function App() @{
	const user = computed(async () => ({ text: 'x' }));

	<main>
		@try {
			<output onIdle={() => {}}>{user.text}</output>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`,
			environment: 'client',
		})
	).virtualModules.find((module) => module.type === 'resume')?.source;
	expect(resume).toContain('installMarklessIdle();');
});
