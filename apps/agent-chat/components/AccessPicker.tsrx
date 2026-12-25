import { computed, state } from '@markless/core';
import { menu } from '@markless/ui';
import { ACCESS_MODES, accessMode } from '../lib/access-modes.ts';
import AccessIcon from './AccessIcon.tsrx';

// T3's permissions chip and its menu: the modes in one row, the one under the pointer or focus named below.
export default function AccessPicker({ mode, onPick }: { readonly mode: string; readonly onPick: (mode: string) => void }) @{
	let previewed = state('');
	const current = computed(() => accessMode(mode));
	// Written as checked={[mode]}, the menu keeps the first mode it was given.
	const checked = computed(() => [mode]);
	const shown = computed(() => accessMode(previewed || mode));

	<menu.root radio checked={checked} onChange={(value: string) => onPick(value)} onOpenChange={() => { previewed = ''; }} class="shrink-0">
		<menu.trigger
			aria-label={`Permissions: ${current.label}`}
			title={`Permissions: ${current.label}. ${current.description}`}
			class="flex h-7 cursor-pointer items-center gap-1.5 rounded-(--control-radius) ps-1.5 pe-2 text-sm font-medium whitespace-nowrap text-phone-muted outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-expanded:bg-accent md:text-foreground/80 md:hover:text-foreground"
		>
			<AccessIcon mode={mode} />
			<span class="sr-only md:not-sr-only">{current.label}</span>
		</menu.trigger>
		<menu.content aria-label="Permissions" class="access-menu z-50 grid w-72 max-w-[calc(100vw-2rem)] gap-1.5 rounded-lg border border-border bg-card px-3 py-2.5 shadow-menu">
			<div class="text-xs font-medium text-muted-foreground" aria-hidden="true">Permissions</div>
			<div class="flex rounded-lg bg-foreground/6 p-0.5">
				@for (const each of ACCESS_MODES; key each.mode) {
					<menu.item
						value={each.mode}
						aria-label={each.label}
						aria-description={each.description}
						onPointerEnter={() => { previewed = each.mode; }}
						onFocusin={(event) => {
							// Opening with a press focuses the first mode; the words stay on the one in use.
							const isMove = event.relatedTarget instanceof Element && event.relatedTarget.role?.startsWith('menuitem');
							if (isMove || event.currentTarget.matches(':focus-visible')) previewed = each.mode;
						}}
						onFocusout={() => (previewed = '')}
						class="flex h-6 flex-1 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-checked:bg-card aria-checked:text-foreground"
					>
						<AccessIcon mode={each.mode} />
					</menu.item>
				}
			</div>
			<div class="grid gap-0.5" aria-hidden="true">
				<span class={previewed === '' || previewed === mode ? 'text-sm text-foreground' : 'text-sm text-muted-foreground'}>{shown.label}</span>
				<span class="min-h-8 text-xs/4 text-muted-foreground">{shown.description}</span>
			</div>
		</menu.content>
	</menu.root>
}
