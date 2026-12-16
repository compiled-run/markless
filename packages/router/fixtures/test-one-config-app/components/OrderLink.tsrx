import { Link } from '@markless/router';

export default function OrderLink({ id }: { readonly id: string }) @{
	<Link href="/orders/[id]" params={{ id }}>Order {id}</Link>
}
