// A trial page has no navbar, so it carries the page's press listener and a hidden sound hub of its own, as the sound rounds do.
import { playSound } from '../../docs/sound.ts';
import { unlockScript } from '../../docs/sound-files.ts';

export default function TrialSound() @{
	<>
		<script>{unlockScript}</script>
		<span data-sound-hub hidden onSoundpress={(press) => playSound(press.detail)} />
	</>
}
