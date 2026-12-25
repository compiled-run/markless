import { state } from '@markless/core';
import { Frame, FramePart, Whole } from '../lib/parts.tsrx';

export default function Parts() @{
	let taps = state(0);

	<main>
		<button class="tap" onClick={() => taps++}>{taps}</button>
		<Whole />
		<Frame>
			<FramePart of="outer" />
			<Frame>
				<FramePart of="inner" />
				<FramePart of="inner" />
			</Frame>
			<FramePart of="outer" />
		</Frame>
	</main>
}
