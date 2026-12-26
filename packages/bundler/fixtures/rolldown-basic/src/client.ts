import App from './root.tsui';

globalThis.dispatchEvent(new CustomEvent('markless:fixture', { detail: App.source }));
