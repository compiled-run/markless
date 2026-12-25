import type { Children } from '@markless/core';

export default function SettingSection({ title, children }: { readonly title: string; readonly children: Children }) @{
	<section class="space-y-2.5">
		<div class="flex min-h-7 items-center px-3 sm:px-4">
			<h2 class="text-base font-semibold text-foreground">{title}</h2>
		</div>
		<div class="setting-group">{children}</div>
	</section>
}
