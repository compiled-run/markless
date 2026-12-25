import LabelledButton from './labelled-button.tsrx';
import { labelled } from './labelled-store.tsrx';

export default function LabelledPage() @{
	const store = labelled();

	<section><output data-count={store.count}>{store.count}</output><LabelledButton open={true} /></section>
}
