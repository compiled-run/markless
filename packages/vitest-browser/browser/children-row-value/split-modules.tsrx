import Card from './card.tsrx';
import Picker from './picker.tsrx';

const choices = [{ value: 'apple' }, { value: 'banana' }];

export default function SplitModulesPage() @{
	<main>
		<Picker name="direct" choices={choices} />
		<Card><Picker name="child" choices={choices} /></Card>
	</main>
}
