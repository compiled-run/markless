import { desk } from './desk.tsrx';

export default function Beside() @{
	const box = desk();
	<nav data-beside>{box.note ? 'open' : 'none'}</nav>
}
