import { orders } from '../server/store.ts';

export default function storePlugin() {
	orders.length = 0;
}
