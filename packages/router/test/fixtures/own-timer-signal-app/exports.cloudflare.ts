import { DurableObject } from 'cloudflare:workers';
import { serverFetch } from 'nitro/app';
// Imported at the top, as an app writes it: the page server's routes import this module too.
import { isolateToken, moduleToken } from './token.ts';

// The app's own object beside the router's: its alarm calls the app's tick route in this isolate.
export class Clock extends DurableObject {
	async arm(ms: number): Promise<void> {
		await this.ctx.storage.setAlarm(Date.now() + ms);
	}

	tokens(): { module: string; isolate: string } {
		return { module: moduleToken(), isolate: isolateToken() };
	}

	async alarm(): Promise<void> {
		await serverFetch('/api/tick', { method: 'POST' });
	}
}
