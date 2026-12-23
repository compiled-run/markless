import type { Children } from '@markless/core';
import SearchBox from './search-box.tsrx';

export default function ShopLayout({ asked, children }: { readonly asked: string; readonly children?: Children }) @{
	<div class="shop">
		<header>
			<SearchBox asked={asked} />
			<label><input type="checkbox" name="stock" data-layout-stock /> In stock</label>
			<a href="/shop-one" data-to-one>One</a>
			<a href="/shop-two" data-to-shop-two>Two</a>
			<a href="/two" data-to-bare>Bare</a>
		</header>
		<main>{children}</main>
	</div>
}
