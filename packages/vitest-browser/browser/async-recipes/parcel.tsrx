import { computed, state } from '@markless/core';
import { loadParcel } from './parcel.ts';

export default function Parcel() @{
	let tick = state(0);
	let following = state(false);
	const parcel = computed(async ({ signal }) => {
		tick;
		return loadParcel(signal);
	});

	<section>
		@try {
			<>
				<p>{parcel.status}</p>
				@if (!parcel.delivered && !following) {
					<button
						onClick={() => {
							following = true;
							const timer = setInterval(() => {
								if (parcel.delivered) {
									clearInterval(timer);
								} else if (!document.hidden) {
									tick++;
								}
							}, 5000);
						}}
					>
						Follow it
					</button>
				}
			</>
		} @pending {
			<p>Finding the parcel</p>
		}
	</section>
}
