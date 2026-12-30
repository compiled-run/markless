// A play mark, for a guide's step that starts the app. 31 x 31, to sit under the drawn files of guide-tree.tsui.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-run.ts
import { sheet } from './pages-run-kit.ts';
import { drawn, solid } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const s = sheet(53201);
save('guide-run-try', drawn(s, 31, 31, [], solid(s, [[7, 4], [16.4, 9.6], [26.4, 15.4], [16.6, 21.4], [7.2, 27], [6.8, 15.6]], '#8ec98a', 1.9)));
