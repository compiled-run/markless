export default function User({ params }: { readonly params: { readonly username: string } }) @{
	<main data-user>{params.username}</main>
}
