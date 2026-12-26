import { store } from '../src/store.ts';

export default () => Response.json({ done: store().tasks.filter((task) => task.done).length });
