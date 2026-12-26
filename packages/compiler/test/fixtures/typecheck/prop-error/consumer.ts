import { Counter } from './counter.tsui';

// `start` is a number in counter.tsui. Under the wildcard shim the props were
// Record<string, unknown> and this passed; against the real signature it does not.
export const wrong = Counter({ start: 'one', label: 'clicks' });
