// The stage figure's values: which scene is set, what each set piece is, and what the live region says after the cue and after the curtain rope.
export type Phase = 'rest' | 'change' | 'curtain';
export type After = 'start' | 'change' | 'curtain';

/** The set pieces, wheeled on in this order and round again. */
export const PIECES = ['a tree', 'a street lamp', 'a throne', 'a little house'] as const;

/** How long the stagehand takes to wheel the next piece on, in milliseconds: the cue light's animation, so reduced motion waits just as long. */
export const CHANGE_MS = 1500;

export const FIRST_SCENE = 1;

/** Which set piece a scene uses: scene 1 is the first piece, scene 5 comes round to it again. */
export const pieceOf = (scene: number) => (((scene - 1) % PIECES.length) + PIECES.length) % PIECES.length;

export const nameOf = (scene: number) => PIECES[pieceOf(scene)] ?? PIECES[0];

export const CUE = 'Go. A stagehand wheels the next set piece on, in front of you. Wait for it.';

export function describeScene(scene: number): string {
	return `Scene ${scene} is set: ${nameOf(scene)}. It was changed on stage while you watched and waited.`;
}

export const ROPE = 'You pull the rope. The curtain comes down, and behind it the stagehand sets the stage for scene 1.';

export const RAISED = `The curtain is up, and scene 1 is already set: ${PIECES[0]}. Nobody waited for it.`;

export const STILL_CHANGING = 'The stagehand is still wheeling the set piece on.';

export const CURTAIN_DOWN = 'The curtain is still down. It goes up in a moment.';
