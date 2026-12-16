import { computed, state } from '@markless/core';
import { heldSave } from './ahq-save.ts';

function Relayed({ onPress }: { readonly onPress: () => unknown }) @{
	<button type="button" data-relayed onClick={onPress}>relayed</button>
}

function CallsProp({ onPress }: { readonly onPress: () => unknown }) @{
	<button type="button" data-child-calls onClick={() => onPress()}>calls</button>
}

export default function ReturnsSavePage() @{
	let checks = state(0);
	const job = computed(async () => ({ checks }));
	<section>
		@try {
			<>
				<p data-checks>{job.checks}</p>
				<button type="button" data-approve onClick={() => heldSave('approve')}>approve</button>
				<button type="button" data-approve-async onClick={async () => heldSave('approve')}>approve</button>
				<Relayed onPress={() => heldSave('approve')} />
				<CallsProp onPress={() => heldSave('approve')} />
				<button type="button" data-reject onClick={() => heldSave('reject')}>reject</button>
				<button type="button" data-check onClick={() => checks++}>check</button>
			</>
		} @pending {
			<p>loading</p>
		} @catch (error) {
			<p data-error>{error.message}</p>
		}
	</section>
}
