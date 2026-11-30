import Side from '../../../components/side.tsrx';

export default function New() @{
	<Side>
		@try {
			<form method="post" action="/api/items">
				<input name="title" aria-label="Title" />
				<button type="submit">Add</button>
			</form>
		} @catch (error) {
			<p>{error.message}</p>
		}
	</Side>
}
