import { definePlugin } from 'nitro';
import { useApp } from '#clock-app';

export default definePlugin((nitroApp) => {
	useApp(nitroApp);
});
