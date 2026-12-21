import { computed } from '@markless/core';
import { Link, type PageProps } from '@markless/router';
import { PersonCard } from '../src/PersonCard.tsrx';
import { peopleNamed } from '../src/people.ts';

export default function PeopleCards({ url }: PageProps) @{
	const wanted = computed(() => url.searchParams.get('name') ?? '');
	const found = computed(() => peopleNamed(wanted));

	<main>
		<nav>
			<Link href="/people-cards">Everyone</Link>
			<Link href="/people-cards?name=ada">Ada</Link>
			<Link href="/people-cards?name=nobody">Nobody</Link>
		</nav>
		<section data-found>
			@if (found.length) {
				<ul>
					@for (const person of found; key person.id) {
						<li><PersonCard name={person.name} /></li>
					}
				</ul>
			} @else {
				<p>No one found</p>
			}
		</section>
	</main>
}
