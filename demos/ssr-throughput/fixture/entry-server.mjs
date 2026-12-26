import { renderToString } from '@markless/web';
import { ESCAPE_SENTINEL } from './data.mjs';
import EscapeHeavy from './escape.tsui';
import News50 from './news-50.tsui';
import News500 from './news-500.tsui';
import ParallelAsync from './parallel.tsui';
import NestedWaterfall from './waterfall.tsui';

const render = (artifact) => renderToString(artifact, { executionLog: 'never' });

export { ESCAPE_SENTINEL };
export const renderNews50 = () => render(News50);
export const renderNews500 = () => render(News500);
export const renderParallelAsync = () => render(ParallelAsync);
export const renderNestedWaterfall = () => render(NestedWaterfall);
export const renderEscapeHeavy = () => render(EscapeHeavy);
