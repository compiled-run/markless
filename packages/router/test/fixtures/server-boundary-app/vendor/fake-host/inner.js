import { AsyncLocalStorage } from 'node:async_hooks';

const label = new AsyncLocalStorage();

export const hostLabel = () => label.run('from the host', () => label.getStore());
