import { BoxReader, BoxRoot, BoxSurface } from './box.tsrx';

export default function BoxPage() @{
	<BoxRoot>
		<button type="button" data-trigger aria-expanded="true">Open</button>
		<BoxSurface>
			<BoxReader id="one" />
		</BoxSurface>
	</BoxRoot>
}
