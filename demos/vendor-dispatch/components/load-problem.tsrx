type LoadProblemProps = {
	readonly what: string;
	readonly retry: () => void;
};

export default function LoadProblem({ what, retry }: LoadProblemProps) @{
	<div class="load-problem" role="alert">
		<style>
			.load-problem {
				padding: 12px 16px;
				border: 1px solid #a01818;
				border-radius: 6px;
				color: #a01818;
			}
			.load-problem p {
				margin: 0 0 8px;
			}
		</style>

		<p>Could not load {what}. The server or the database may be down.</p>
		<button type="button" onClick={retry}>Try again</button>
	</div>
}
