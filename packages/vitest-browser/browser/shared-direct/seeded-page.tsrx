import { Reader, Seeder } from './readers.tsrx';

export default function SeededPage() @{
	<main>
		<Seeder start="ink" />
		<Reader />
	</main>
}
