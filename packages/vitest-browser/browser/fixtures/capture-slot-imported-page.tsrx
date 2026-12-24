import { state } from '@markless/core';
import { ImportedSequence } from './capture-slot-imported-child.tsrx';

export default function CaptureSlotImportedPage() @{
	let sequence = state('idle');
	let seen = state('nothing');

	<section data-capture-slot-imported>
		<ImportedSequence
			label="Imported aurora"
			onStep={async (value) => {
				sequence = value + ':started';
				await Promise.resolve();
				sequence = value + ':settled';
			}}
			onAfter={(value) => {
				seen = sequence;
				sequence = sequence + '>' + value;
			}}
		/>
		<output data-imported-order>{sequence}</output>
		<output data-imported-seen>{seen}</output>
	</section>
}
