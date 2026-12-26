import { store } from '../src/store.ts';

export default () => Response.json(store().tasks);
