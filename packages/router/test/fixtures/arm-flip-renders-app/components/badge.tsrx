export default function Badge({ path }: { readonly path: string }) @{
	<div class="badge"><svg viewBox="0 0 10 10"><path d="M0 0h10v10z" /></svg><span>{path}</span></div>
}
