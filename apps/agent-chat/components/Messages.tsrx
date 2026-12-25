import { toaster } from '@markless/ui';
import CopyError from './CopyError.tsrx';

// What went wrong, until it is dismissed.
export default function Messages() @{
	const toasts = toaster.state();

	<toaster.root role="region" aria-label="Messages" class="messages">
		<div role="presentation">
			@for (const message of toasts.queue; key message.id) {
				<toaster.item toast={message} class="message">
					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-2 font-medium text-foreground">
							<svg class={`size-4 shrink-0 ${message.tone === 'error' ? 'text-destructive' : 'text-primary'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 8v4M12 16h.01" /></svg>
							<toaster.itemtitle class="min-w-0" />
						</div>
						<toaster.itemdescription class="text-muted-foreground [overflow-wrap:anywhere]" />
					</div>
					<CopyError text={message.description} />
					<toaster.itemclose aria-label="Dismiss" class="message-close">
						<svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
					</toaster.itemclose>
				</toaster.item>
			}
		</div>
	</toaster.root>
}
