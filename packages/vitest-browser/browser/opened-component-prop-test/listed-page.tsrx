import { Words } from './listed-words.tsrx';

/** <Words> is there from the start, with other words than its own file gives it. */
export default function ListedPage() @{
	<main><Words words={['koala', 'wombat']} note="" /></main>
}
