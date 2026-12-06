import { state } from '@markless/core';

function runtimeName(): string {
	const versions = globalThis.process?.versions;
	return typeof versions?.node === 'string' ? 'node' : 'not node';
}

function soon(task: () => void): string {
	if (typeof globalThis.setImmediate === 'function') {
		globalThis.setImmediate(task);
		return 'setImmediate';
	}
	setTimeout(task, 0);
	return 'setTimeout';
}

function byteCount(text: string): number {
	return 'Buffer' in globalThis ? Buffer.byteLength(text) : text.length;
}

export default function App() @{
	let runtime = state('unknown');
	let timer = state('unknown');
	let bytes = state(0);
	<main>
		<h1>Absent globals</h1>
		<p>Runtime: {runtime}</p>
		<p>Timer: {timer}</p>
		<p>Bytes: {bytes}</p>
		<button
			onClick={() => {
				runtime = runtimeName();
				timer = soon(() => {});
				bytes = byteCount('four');
			}}
		>
			Check
		</button>
	</main>
}
