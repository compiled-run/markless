import { computed } from '@markless/core';
import { answer } from '../matched-values/gates.ts';
import { Upload } from './upload.tsrx';

export function Panel({ tab, ticks, onUpload }: { tab: string; ticks: number; onUpload: (tab: string) => void }) @{
	const notes = computed(async () => answer(`notes:${tab}`, `Notes for ${tab}`));

	@try {
		<article data-panel>
			<h3 data-ticks>{ticks}</h3>
			<p data-body>{notes}</p>
			<Upload tab={tab} onUpload={onUpload} />
		</article>
	} @pending {
		<p data-fallback>Loading</p>
	}
}

export function SplitPanel({ tab, ticks, onUpload }: { tab: string; ticks: number; onUpload: (tab: string) => void }) @{
	const notes = computed(async () => answer(`notes:${tab}`, `Notes for ${tab}`));

	<article data-panel>
		<h3 data-ticks>{ticks}</h3>
		@try {
			<>
				<p data-body>{notes}</p>
				<Upload tab={tab} onUpload={onUpload} />
			</>
		} @pending {
			<p data-inner-fallback>Loading {tab}</p>
		}
	</article>
}
