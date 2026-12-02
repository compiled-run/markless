import { shell } from '../src/shell.tsrx';

export default function CartSidebar() @{
	<nav data-app="sidebar">
		@if (shell.sidebarOpen) {
			<aside data-open-cart>{shell.activeCartId}</aside>
		}
		<button type="button" data-toggle onClick={() => shell.toggleSidebar()}>Toggle</button>
	</nav>
}
