import { computed, state } from '@markless/core';
import * as rooms from './rooms.ts';
import * as walk from './walk.ts';

export default function Corridor() @{
	let door = state<rooms.Door>('red');
	let inside = state(false);

	const room = computed(async () =>
		rooms.open(door),
	);

	function goThrough(next: rooms.Door) {
		if (!inside) door = next;
		inside = !inside;
	}

	<section
		class="corridor"
		tabindex="0"
		aria-label="Corridor: arrow keys walk"
		onClick={(event) =>
			walk.click(event, goThrough)}
		onKeyDown={(event) =>
			walk.key(event, goThrough)}
		onPointerDown={(event) =>
			walk.press(event, goThrough)}
		onKeyUp={walk.release}
		onPointerUp={walk.lift}
		onPointerOut={walk.lift}
		onPointerCancel={walk.lift}
		onFocusOut={walk.leave}
	>
		@if (inside) {
			<div class="screen">
				@try {
					<p class="room" data-room={room.kind}>
						{room.name}
					</p>
				} @pending {
					<p class="loading">
						{rooms.tip(door)}
					</p>
				}
			</div>
		}

		<i class="knight" />

		<p class="said">
			{rooms.where(door, inside)}
		</p>

		<p class="pad">
			@for (const pad of walk.pads; key pad.way) {
				<button
					class={pad.name}
					aria-label={pad.label}
					data-way={pad.way}
				/>
			}
		</p>
	</section>
}
