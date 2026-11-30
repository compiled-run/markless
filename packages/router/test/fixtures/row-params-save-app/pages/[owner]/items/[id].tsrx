import type { PageProps } from '@markless/router';
import Side from '../../../components/side.tsrx';

export default function Item({ params }: PageProps<{ owner: string; id: string }>) @{
	<Side>
		<h2>{params.id}</h2>
	</Side>
}
