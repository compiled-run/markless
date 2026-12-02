import { shell } from '../src/shell.tsrx';

export default function HeaderCartButton() @{
	<header data-app="header">
		<button
			type="button"
			data-open
			onClick={() => {
				shell.activeCartId = 'cart-7';
				shell.sidebarOpen = true;
			}}
		>
			Cart
		</button>
		<button type="button" data-toggle onClick={() => shell.toggleSidebar()}>
			{shell.sidebarOpen ? 'Hide cart' : 'Show cart'}
		</button>
	</header>
}
