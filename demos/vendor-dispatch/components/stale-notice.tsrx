import { computed } from '@markless/core';
import { formatClockTime } from '../lib/format.ts';

const staleAfterMs = 10_000;

type StaleNoticeProps = {
	readonly loadedAt: Date;
	readonly now: number;
};

export default function StaleNotice({ loadedAt, now }: StaleNoticeProps) @{
	const stale = computed(() => now - loadedAt.getTime() > staleAfterMs);

	<p class="stale" role="status">
		<style>
			.stale {
				margin: 0 0 12px;
				color: #6b4b00;
			}
		</style>

		@if (stale) {
			<span>
				Last updated at {formatClockTime(loadedAt)}. The newest check has not answered
				yet, so this may be out of date.
			</span>
		}
	</p>
}
