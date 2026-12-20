import { state } from '@markless/core';
import { FoldContent, FoldRoot, FoldTrigger } from './fold-family.tsrx';

function FoldBody() @{
	const seen = state({ toggles: 0 });

	<div data-body>
		<FoldRoot onChange={() => (seen.toggles = seen.toggles + 1)}>
			<FoldTrigger>More</FoldTrigger>
			<FoldContent>Details</FoldContent>
		</FoldRoot>
		<output data-toggles>{seen.toggles}</output>
	</div>
}

function QuietBody() @{
	<FoldRoot>
		<FoldTrigger>Quiet</FoldTrigger>
		<FoldContent>Hush</FoldContent>
	</FoldRoot>
}

export default function AwcsPage() @{
	let isOpen = state(false);

	<main>
		<FoldRoot>
			<FoldTrigger>Outside</FoldTrigger>
			<FoldContent>Out</FoldContent>
		</FoldRoot>
		<button type="button" data-open onClick={() => (isOpen = isOpen !== true)}>Open</button>
		@if (isOpen) {
			<>
				<FoldBody />
				<QuietBody />
			</>
		}
	</main>
}
