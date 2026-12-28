// "Fight or run?" round, variant 1: the heroes take turns. Each attack is drawn where it meets her glow, alone, with its "tink", and falling.
import { write } from './kit.ts';
import { arrow, marksDrawing, slashWave, sparkBall, tink, writeFightShared } from './conditionals-fight-kit.ts';

// Where each attack meets the edge of her glow.
const SPARK = [116, 142] as const;
const ARROW = [128, 156] as const;
const SLASH = [146, 166] as const;

writeFightShared();
write('fight-spark', marksDrawing(8301, (s) => sparkBall(s, ...SPARK, [44, 160])));
write('fight-spark-hit', marksDrawing(8302, (s) => (tink(s, ...SPARK), sparkBall(s, ...SPARK, [44, 160]))));
write('fight-spark-drop', marksDrawing(8303, (s) => sparkBall(s, ...SPARK, [SPARK[0] + 2, SPARK[1] - 20])));
write('fight-arrow', marksDrawing(8311, (s) => arrow(s, [ARROW[0] - 13, ARROW[1] + 15], [...ARROW])));
write('fight-arrow-hit', marksDrawing(8312, (s) => (tink(s, ...ARROW), arrow(s, [ARROW[0] - 13, ARROW[1] + 15], [...ARROW]))));
write('fight-arrow-drop', marksDrawing(8313, (s) => arrow(s, [ARROW[0] + 1, ARROW[1] - 19], [ARROW[0], ARROW[1]])));
write('fight-slash', marksDrawing(8321, (s) => slashWave(s, ...SLASH)));
write('fight-slash-hit', marksDrawing(8322, (s) => (tink(s, ...SLASH), slashWave(s, ...SLASH))));
