import { computed } from '@markless/core';
import { Link, type PageProps } from '@markless/router';
import { findPeople } from '../src/people.ts';

export default function People({ url }: PageProps) @{
	const wanted = computed(() => url.searchParams.get('name') ?? '');
	const found = computed(async () => ({ people: await findPeople(wanted) }));

	<main>
		<nav>
			<Link href="/people">Everyone</Link>
			<Link href="/people?name=ada">Ada</Link>
			<Link href="/people?name=nobody">Nobody</Link>
		</nav>
		@try {
			<section data-found>
				@if (found.people.length) {
					<ul>
						@for (const person of found.people; key person.id) {
							<li><a href={`/people/${person.name}`}>{person.name}</a></li>
						}
					</ul>
				} @else {
					<p>No one found</p>
				}
			</section>
		} @catch (error) {
			<p data-error>{error.message}</p>
		}
	</main>
}
