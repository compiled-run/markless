export default function TornPaper({ bounds }: { bounds: string }) @{
	<div class="torn-strip" style={bounds} aria-hidden="true">
		<span class="torn-art">
			<span class="torn-cast">
				<span class="torn-below"></span>
				<span class="torn-beside"></span>
				<span class="torn-corner"></span>
			</span>
			<span class="torn-middle"></span>
			<span class="torn-band torn-upper"></span>
			<span class="torn-band torn-lower"></span>
			<span class="torn-ends"></span>
		</span>
		<style>
			.torn-strip[aria-hidden] {
				position: absolute;
				margin: 0;
				pointer-events: none;
			}

			.torn-strip[aria-hidden] > .torn-art {
				rotate: none;
			}

			.torn-strip .torn-middle {
				inset-block: 14px 10px;
			}
		</style>
	</div>
}
