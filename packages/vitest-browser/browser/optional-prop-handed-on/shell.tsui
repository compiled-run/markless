type User = { picture: { src?: string } | null };

function Picture({ src }: { src?: string }) @{
	<b data-src={src || undefined}>{src ?? 'none'}</b>
}

/** Hands a field of its own prop on, in each spelling. */
export function Shell({ me, children }: { me: User; children?: unknown }) @{
	<main>
		<Picture src={me.picture?.src} />
		<Picture src={me.picture!.src} />
		{children}
	</main>
}
