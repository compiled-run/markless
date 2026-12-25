// The compiler's pass chain in run order, read from its registry at build time, in a closed collapsible.
import Collapsible from '../../docs/collapsible.tsrx';
import { passLines } from './passes.ts';

export default function PassList() @{
	<Collapsible sprite="bulb" summary="Which passes does the compiler run, and in what order?">
		<p>
			The first pass reads the file into the <em>semantic graph</em>: every value, element, read and write in it. A piece of code that runs on its own is called a <em>symbol</em>.
		</p>
		<ol class="pass-list">
			@for (const pass of passLines; key pass.id) {
				<li>
					<code>{pass.id}</code>
					<span>{pass.does}</span>
				</li>
			}
		</ol>
		<style>
			.pass-list {
				display: grid;
				gap: 0.35rem;
				margin: var(--space-s) 0 var(--space-m);
				padding-inline-start: 1.6rem;
			}

			.pass-list li {
				display: grid;
				gap: 0.1rem;
			}
		</style>
	</Collapsible>
}
