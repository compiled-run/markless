import type { StepDetail } from '../lib/timeline.ts';

// On its own because a list two @if deep in a row of the timeline would keep every new row off the page.
export default function GivenAnswers({ answers }: { readonly answers: StepDetail['answers'] }) @{
	<div data-role="step-detail" class="ms-7.5 mt-2 space-y-2 text-sm whitespace-pre-wrap text-muted-foreground">
		@for (const given of answers; key given.key) {
			<div class="space-y-1">
				<p class="empty:hidden">{given.question}</p>
				<p class="ms-3 empty:hidden">{given.text}</p>
			</div>
		}
	</div>
}
