import { computed, state } from '@markless/core';
import { loadTodos } from '../src/todos.ts';

function ArmForm({ name }: { name: string }) @{
	<form method="post" action="/api/todos" data-arm-form={name}>
		<input name="title" aria-label={`Title in ${name}`} />
		<button type="submit">Add in {name}</button>
	</form>
}

// A form in each kind of arm inside a @try with a @catch, each sent in place like one beside them.
export default function Arms() @{
	const todos = computed(async () => await loadTodos());
	let opened = state(false);

	<main data-page="arms">
		<button type="button" data-open onClick={() => (opened = !opened)}>Open</button>
		@try {
			<section>
				@if (todos.length > 0) {
					<form method="post" action="/api/todos" data-arm-form="if">
						<input name="title" aria-label="Title in if" />
						<button type="submit">Add in if</button>
					</form>
				}
				@if (todos.length === 0) {
					<p>Empty</p>
				} @else {
					<article>
						<form method="post" action="/api/todos" data-arm-form="else">
							<input name="title" aria-label="Title in else" />
							<button type="submit">Add in else</button>
						</form>
						@if (todos[0].title.length > 0) {
							<form method="post" action="/api/todos" data-arm-form="nested">
								<input name="title" aria-label="Title in nested" />
								<button type="submit">Add in nested</button>
							</form>
						}
					</article>
				}
				@switch (todos.length > 0 ? 'some' : 'none') {
					@case 'some': {
						<form method="post" action="/api/todos" data-arm-form="switch">
							<input name="title" aria-label="Title in switch" />
							<button type="submit">Add in switch</button>
						</form>
					}
					@default: {
						<p>None</p>
					}
				}
				@if (todos.length > 0) {
					<ArmForm name="component" />
				}
				@if (opened) {
					<form method="post" action="/api/todos" data-arm-form="opened">
						<input name="title" aria-label="Title in opened" />
						<button type="submit">Add in opened</button>
					</form>
				}
				<form method="post" action="/api/todos" data-arm-form="repeat">
					<input name="title" aria-label="Title in repeat" />
					@for (const todo of todos; key todo.id) {
						<label>
							<input type="radio" name="after" value={todo.id} />
							{todo.title}
						</label>
					}
					<button type="submit">Add in repeat</button>
				</form>
				<ul data-list>
					@for (const todo of todos; key todo.id) {
						<li>{todo.title}</li>
					}
				</ul>
			</section>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-arms-error>{error.message}</p>
		}
	</main>
}
