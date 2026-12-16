import { candidateLines, type Entry } from '../src/history.ts';

export default function Candidates({ entry }: { readonly entry: Entry }) @{
	<ul data-list="component">
		@for (const line of candidateLines(entry); key line) {
			<li data-key={line}>{line}</li>
		}
	</ul>
}
