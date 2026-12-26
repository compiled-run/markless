// "Fight or run?" round, variant 3: she flicks one finger without looking. The wizard's hat is drawn on its own so it can fly off, and a z drifts up off her each turn.
import { write } from './kit.ts';
import { FIGHT_POSE, heroDrawing, marksDrawing, writeFightShared, zee } from './conditionals-fight-kit.ts';

writeFightShared();
write('fight-wizard-bare', heroDrawing(8501, 'wizard', FIGHT_POSE.wizard, 1, { hat: false }));
write('fight-hat', heroDrawing(8502, 'wizard', FIGHT_POSE.wizard, 1, { hat: 'only' }));
write('fight-z', marksDrawing(8511, (s) => {
	zee(s, 140, 54, 9);
	zee(s, 124, 42, 12);
}));
