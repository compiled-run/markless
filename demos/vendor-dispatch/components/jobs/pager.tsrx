type JobPagerProps = {
	readonly olderAddress: string | null;
	readonly newestAddress: string | null;
};

export default function JobPager({ olderAddress, newestAddress }: JobPagerProps) @{
	<nav class="pager" aria-label="Pages of jobs">
		<style>
			.pager {
				display: flex;
				flex-wrap: wrap;
				gap: 8px 24px;
				padding: 16px 0;
			}
		</style>

		@if (newestAddress !== null) {
			<a href={newestAddress}>Newest jobs</a>
		}
		@if (olderAddress !== null) {
			<a href={olderAddress}>Older jobs</a>
		}
	</nav>
}
