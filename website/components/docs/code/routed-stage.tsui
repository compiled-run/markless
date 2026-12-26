import type { Children } from '@markless/core';
import './address-bar.css';
import './address-bar.art.css';

/** A routed block's starter as the docs page first shows it: the page its address opens, inert until the result frame takes over. */
export default function RoutedStage({ address, children }: { readonly address: string; readonly children?: Children }) @{
	<div class="code-routed" data-code-address={address}>
		<div class="code-address">
			<label class="code-address-bar">
				<span class="code-address-path">
					<input aria-label="Address" value={address} readonly />
				</span>
			</label>
		</div>
		<div class="code-routed-page">{children}</div>
	</div>
}
