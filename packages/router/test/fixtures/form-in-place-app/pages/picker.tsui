import { computed } from '@markless/core';
import { loadTodos } from '../src/todos.ts';

const kinds = [
	{ value: 'plumbing', label: 'Plumbing' },
	{ value: 'roofing', label: 'Roofing' },
];

// A form whose choices repeat over a list, inside a @try with a @catch, inside the @try of the page's loaded value.
export default function Picker() @{
	const todos = computed(async () => await loadTodos());

	<main data-page="picker">
		@try {
			<section>
				<p data-count>{todos.length}</p>
				@try {
					<form method="post" action="/api/todos" data-picker>
						<input name="title" aria-label="Title" />
						@for (const kind of kinds; key kind.value) {
							<label>
								<input type="radio" name="kind" value={kind.value} />
								{kind.label}
							</label>
						}
						<button type="submit">Add</button>
					</form>
				} @catch (error, reset) {
					<p data-picker-error>
						{error.message}
						<button type="button" data-dismiss onClick={reset}>Dismiss</button>
					</p>
				}
				<ul data-list>
					@for (const todo of todos; key todo.id) {
						<li>{todo.title}</li>
					}
				</ul>
			</section>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
