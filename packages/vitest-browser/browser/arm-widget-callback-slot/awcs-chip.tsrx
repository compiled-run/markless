import { state } from '@markless/core';
import { FoldContent, FoldRoot, FoldTrigger } from './fold-family.tsrx';

export default function Chip() @{
	const seen = state({ toggles: 0 });

	<div>
		<FoldRoot onChange={() => (seen.toggles = seen.toggles + 1)}>
			<FoldTrigger>More</FoldTrigger>
			<FoldContent>Details</FoldContent>
		</FoldRoot>
		<output data-toggles>{seen.toggles}</output>
	</div>
}
