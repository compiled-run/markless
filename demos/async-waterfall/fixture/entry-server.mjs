import { renderToString } from '@markless/web';
import App from './app.tsui';

export async function renderApp({ resumeModuleUrl, modulePreloads } = {}) {
	return renderToString(App, { executionLog: 'never', resumeModuleUrl, modulePreloads });
}
