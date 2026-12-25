export default function Placeholder({ label }: { readonly label: string }) @{
	<div role="status" aria-label={label}><span>…</span></div>
}
