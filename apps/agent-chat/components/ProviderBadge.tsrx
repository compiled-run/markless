// An agent's initials on its own colour: the makers' logos stay out of this app.
export default function ProviderBadge({ initials, accent, large }: { readonly initials: string; readonly accent: string; readonly large: boolean }) @{
	<span
		aria-hidden="true"
		style={{ backgroundColor: accent || undefined, color: accent ? 'white' : undefined }}
		class={large
			? 'flex size-6 shrink-0 items-center justify-center rounded-md bg-foreground/10 text-[10px] font-semibold text-foreground'
			: 'flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-foreground/10 text-[8px] font-semibold text-foreground'}
	>{initials}</span>
}
