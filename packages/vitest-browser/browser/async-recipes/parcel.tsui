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
			<div>
				<p>{parcel.status}</p>
				<button
					hidden={parcel.delivered || following}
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
			</div>
		} @pending {
			<p>Finding the parcel</p>
		}
	</section>
}
