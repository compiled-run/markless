import { shared, state } from '@markless/core';

export const shell = shared(() => {
	const s = state({ sidebarOpen: false, activeCartId: '' });
	return {
		...s,
		toggleSidebar() {
			s.sidebarOpen = !s.sidebarOpen;
		},
	};
});
