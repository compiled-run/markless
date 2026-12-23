export function PersonCard({ name }: { readonly name: string }) @{
	<a href={`/people/${name}`}>{name}</a>
}
