import type { ThreadMark as Mark } from '../lib/thread-mark.ts';

// The word, icon and time that say what a thread's agent is doing.
export default function ThreadMark({ id, mark, time }: { readonly id: string; readonly mark: Mark; readonly time: string }) @{
	<span data-tone={mark.tone} class="thread-mark">
		@if (mark.label !== '') {
			<>
				<svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<mask id={`mark-${id}`}>
						<rect width="24" height="24" fill="white" stroke="none" />
						<path d={mark.glyph} stroke="black" stroke-width="2.5" />
					</mask>
					<path d={mark.shape} fill="currentColor" mask={`url(#mark-${id})`} />
					<path d={mark.lines} />
				</svg>
				<span>{mark.label}</span>
			</>
		}
		<span aria-hidden={mark.label !== '' ? 'true' : undefined} class="tabular-nums">{time}</span>
	</span>
}
