export default function Chip({ kind, name }: { readonly kind: string | null | false; readonly name: string }) @{
	<button type="button" class={kind} data-case={name} data-kind={kind}>{kind}</button>
}
