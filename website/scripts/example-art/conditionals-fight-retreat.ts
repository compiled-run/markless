// "Fight or run?" round, variant 4: the party runs off one by one and walks back in sheepishly; each hero drawn running away and walking back.
import { write } from './kit.ts';
import { heroDrawing, writeFightShared } from './conditionals-fight-kit.ts';

writeFightShared();
for (const [i, who] of (['wizard', 'archer', 'knight'] as const).entries()) {
	write(`fight-run-${who}`, heroDrawing(8601 + i, who, 'run', -1, { streak: true }));
	write(`fight-walk-${who}`, heroDrawing(8611 + i, who, 'walk', 1, { sweat: true }));
}
