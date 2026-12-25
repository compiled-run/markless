import { computed, state } from '@markless/core';
import { postsAt } from './posts.ts';

// The block is drawn by a child given a value off the row's own item, and its open arm holds a nested @if.
function LikesBlock({ likes }: { likes: number }) @{
	let deep = state(false);

	<p>
		@if (likes) {
			<span data-note data-likes={likes}>
				<button data-deeper onClick={() => (deep = !deep)}>More</button>
				@if (deep) {
					<em data-deep>More</em>
				}
			</span>
		} @else {
			<span data-closed>closed</span>
		}
	</p>
}

export default function Page() @{
	let liked = state<number[]>([]);
	const posts = computed(async () => postsAt(0, liked));

	<section>
		<button data-like onClick={() => (liked = [...liked, 1])}>Like</button>
		@try {
			<ul>
				@for (const post of posts; key post.id) {
					<li><LikesBlock likes={post.likes} /></li>
				}
			</ul>
		} @pending {
			<p data-loading>Loading</p>
		}
	</section>
}
