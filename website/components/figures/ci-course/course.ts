// The same course twice: one level per CI job, played at home with the D-pad, then run on GitHub by itself after the push.

/** One level per job. `run` is the job's check command from ci.yml, as the sign shows it. Tiles: `.` the floor, `c` a stack of books, `C` two stacks, `b` a bug. */
export const JOBS = [
	{ job: 'agent-files', run: ['pnpm dlx @intellectronica/', 'ruler@0.3.44 apply'], tiles: '....b...' },
	{ job: 'typecheck', run: ['pnpm typecheck'], tiles: '..c..b..' },
	{ job: 'unit', run: ['pnpm exec vp test', '--project node'], tiles: '.b..cC..' },
	{ job: 'browser', run: ['pnpm exec vp test', '--project browser'], tiles: '...cb...' },
] as const;

/** The HUD's columns: the four jobs, then `test`, the gate job that fails when any other job fails. */
export const LANES = [...JOBS.map((level) => level.job), 'test'];
export const TEST = LANES.length - 1;
/** The checks `main` requires before the merge queue lands a change. */
export const REQUIRED = [0, 1, TEST];

export const COLS = 8;
export const FINISH = 6;
/** On GitHub the course ends with one more screen: the merge gate, then `main`. */
export const GATE_LEVEL = JOBS.length;
export const GATE_COL = 5;
const FAST = 3;

export type World = 'home' | 'cloud';
export type Input = 'left' | 'right' | 'hop';
export type Move = 'rest' | 'walk' | 'hop' | 'bump' | 'stomp' | 'hurt' | 'launch' | 'fall' | 'land' | 'open' | 'merged';

/** A lane's mark: `-` not run, `0` not finished, `1` passed, `2` failed. */
export interface Game {
	readonly world: World;
	readonly x: number;
	readonly h: number;
	readonly move: Move;
	/** Where the move starts, mid-way and ends, in tiles from where the commit now stands. */
	readonly path: readonly [number, number, number, number, number, number];
	readonly ms: number;
	readonly beat: 'a' | 'b';
	readonly face: 'right' | 'left';
	readonly homeLevels: number;
	readonly fixed: string;
	readonly home: string;
	readonly cloud: string;
	readonly stamp: number;
	readonly done: boolean;
	readonly said: string;
}

export const start = (): Game => ({
	world: 'home',
	x: 0,
	h: 0,
	move: 'rest',
	path: [0, 0, 0, 0, 0, 0],
	ms: 120,
	beat: 'a',
	face: 'right',
	homeLevels: FAST,
	fixed: '0000',
	home: '000-',
	cloud: '-----',
	stamp: -1,
	done: false,
	said: 'At home. Walk with the arrows and jump on the bug.',
});

const levelOf = (x: number) => Math.floor(x / COLS);
const tileAt = (x: number): string => JOBS[levelOf(x)]?.tiles[x % COLS] ?? '.';
export const heightAt = (x: number) => (tileAt(x) === 'C' ? 2 : tileAt(x) === 'c' ? 1 : 0);
const liveBug = (game: Game, x: number) => tileAt(x) === 'b' && game.fixed[levelOf(x)] !== '1';
const lastLevel = (game: Game) => (game.world === 'home' ? game.homeLevels - 1 : GATE_LEVEL);
const mark = (marks: string, at: number, to: string) => marks.slice(0, at) + to + marks.slice(at + 1);
const flip = (game: Game) => (game.beat === 'a' ? 'b' : 'a');

function go(game: Game, move: Move, x: number, h: number, path: Game['path'], ms: number, extra: Partial<Game> = {}): Game {
	return { ...game, move, x, h, path, ms, beat: flip(game), stamp: -1, ...extra };
}

/** Where a press takes the commit, or the same game when it cannot move now. */
export function press(game: Game, input: Input): Game {
	if (game.move !== 'rest') return game;
	if (game.world === 'cloud' && !game.done) return game;
	const level = levelOf(game.x);
	if (input === 'left') {
		const floor = game.done ? GATE_LEVEL * COLS + GATE_COL + 1 : level * COLS;
		if (game.x <= floor || heightAt(game.x - 1) > game.h) return go(game, 'bump', game.x, game.h, [0, 0, -0.25, 0, 0, 0], 180, { face: 'left' });
		const down = game.h - heightAt(game.x - 1);
		return go(game, 'walk', game.x - 1, heightAt(game.x - 1), [1, down, 0.5, down / 2, 0, 0], 170, { face: 'left' });
	}
	return forward(game, input === 'hop');
}

function forward(game: Game, hop: boolean): Game {
	const to = game.x + 1;
	const end = game.done ? GATE_LEVEL * COLS + COLS - 1 : (lastLevel(game) + 1) * COLS - 1;
	const climb = heightAt(to) - game.h;
	if (to > end || climb > (hop ? 1 : 0)) return go(game, 'bump', game.x, game.h, [0, 0, 0.25, hop ? 0.4 : 0, 0, 0], 180, { face: 'right' });
	const h = heightAt(to);
	const path: Game['path'] = [-1, -climb, -0.5, hop ? 1.1 : -climb / 2, 0, 0];
	if (liveBug(game, to) && !hop && game.h === 0) return hurt(game, to);
	if (liveBug(game, to)) {
		const level = levelOf(to);
		return go(game, 'stomp', to, h, [-1, -climb, -0.5, 1.2, 0, 0], 320, { face: 'right', fixed: mark(game.fixed, level, '1'), said: `Squashed the ${JOBS[level]?.job} bug.` });
	}
	if (game.world === 'home' && to === game.homeLevels * COLS - 1) return go(game, 'launch', to, h, [-1, -climb, 0, -0.3, 0, 7], 900, { face: 'right', said: 'git push: up to GitHub, where the same course runs.' });
	return go(game, hop ? 'hop' : 'walk', to, h, path, hop ? 300 : 170, { face: 'right' });
}

/** Walking into a bug fails that level's job: the commit is knocked back to the level's start. */
function hurt(game: Game, bugAt: number): Game {
	const level = levelOf(bugAt);
	const back = level * COLS;
	const job = JOBS[level]?.job ?? '';
	const cloud = game.world === 'cloud';
	return go(game, 'hurt', back, 0, [game.x - back + 0.4, 0, (game.x - back) / 2, 2, 0, 0], 650, {
		face: 'right',
		home: cloud ? game.home : mark(game.home, level, '2'),
		cloud: cloud ? mark(mark(game.cloud, level, '2'), TEST, '2') : game.cloud,
		stamp: level,
		said: cloud ? `${job} failed on GitHub, so test fails and the gate stays shut.` : `${job} failed. Fix it at home and run it again.`,
	});
}

/** What happens when a move's animation ends. */
export function settle(game: Game): Game {
	const level = levelOf(game.x);
	const col = game.x % COLS;
	const rest: Game = { ...game, move: 'rest', path: [0, 0, 0, 0, 0, 0] };
	if (game.move === 'launch') {
		return { ...rest, beat: flip(game), world: 'cloud', x: 0, h: 0, move: 'land', path: [0, 6, 0, 3, 0, 0], ms: 700, cloud: '00000', said: 'On GitHub, CI runs the same levels by itself.' };
	}
	if (game.move === 'hurt') {
		if (game.world !== 'cloud') return { ...rest, stamp: game.stamp };
		return { ...rest, beat: flip(game), move: 'fall', path: [0, 0, 0, -1, 0, -7], ms: 1100, stamp: game.stamp };
	}
	if (game.move === 'fall') {
		const browser = JOBS.length - 1;
		return {
			...rest,
			beat: flip(game),
			world: 'home',
			homeLevels: JOBS.length,
			x: browser * COLS,
			h: 0,
			move: 'land',
			path: [0, 6, 0, 3, 0, 0],
			ms: 700,
			home: mark(game.home, browser, '0'),
			said: `Back home on ${JOBS[browser]?.job}: run that job here with the same command.`,
		};
	}
	if (game.move === 'open') return { ...rest, cloud: game.cloud, done: false };
	if (game.move === 'merged') return { ...rest, done: true, said: 'Merged into main.' };
	const reached = game.move === 'walk' || game.move === 'hop' || game.move === 'stomp';
	if (reached && col === FINISH && level < JOBS.length) {
		if (game.world === 'home') return { ...rest, home: mark(game.home, level, '1'), said: `${JOBS[level]?.job} passed at home.` };
		return { ...rest, cloud: mark(game.cloud, level, '1'), said: `${JOBS[level]?.job} passed on GitHub.` };
	}
	return rest;
}

/** On GitHub nobody holds the D-pad: the run takes the next step by itself, crates and bugs as they come. */
export function auto(game: Game): Game {
	if (game.world !== 'cloud' || game.done || game.move !== 'rest') return game;
	const level = levelOf(game.x);
	const col = game.x % COLS;
	if (level === GATE_LEVEL && col === GATE_COL - 1 && game.cloud[TEST] === '0') {
		const passed = game.cloud.slice(0, TEST).split('').every((lane) => lane === '1');
		if (!passed) return go(game, 'fall', game.x, game.h, [0, 0, 0, -1, 0, -7], 1100, { cloud: mark(game.cloud, TEST, '2') });
		return go(game, 'open', game.x, game.h, [0, 0, 0, 0, 0, 0], 900, { cloud: mark(game.cloud, TEST, '1'), said: 'Every check passed, so test passes and the gate opens.' });
	}
	if (level === GATE_LEVEL && col === FINISH) return go(game, 'merged', game.x, game.h, [0, 0, 0, 1.4, 0, 0], 1300, {});
	if (liveBug(game, game.x + 1)) return hurt(game, game.x + 1);
	const hop = heightAt(game.x + 1) > game.h;
	const next = forward({ ...game, done: false }, hop);
	return { ...next, ms: hop ? 260 : 140 };
}

/** Style for the commit's place and the move it is making. */
export function commitStyle(game: Game): string {
	const [fx, fy, mx, my, tx, ty] = game.path;
	return `--x: ${game.x % COLS}; --level: ${levelOf(game.x)}; --h: ${game.h}; --fx: ${fx}; --fy: ${fy}; --mx: ${mx}; --my: ${my}; --tx: ${tx}; --ty: ${ty}; --ms: ${game.ms}`;
}

export const cameraStyle = (game: Game) => `--level: ${levelOf(game.x)}`;
export const frameOf = (game: Game) => (game.done && game.move === 'rest' ? 'cheer' : game.move);
/** One attribute for the move under way, so a sound sees its world, move and beat change together. */
export const stepOf = (game: Game) => `${game.world} ${frameOf(game)} ${game.beat}`;

const place = (level: number, x: number, y = 0) => `--level: ${level}; --x: ${x}; --y: ${y}`;

/** What stands on each level, the same in both worlds. */
export const SIGNS = JOBS.map((level, index) => ({ key: index, job: level.job, run: level.run.join('\n'), style: place(index, 0) }));
export const BOOKS = JOBS.flatMap((level, index) =>
	[...level.tiles].flatMap((tile, col) => (tile === 'c' ? [place(index, col)] : tile === 'C' ? [place(index, col), place(index, col, 1)] : [])),
).map((style, key) => ({ key, style }));
export const BUGS = JOBS.map((level, index) => ({ key: index, style: place(index, level.tiles.indexOf('b')) }));
export const CLIPBOARDS = JOBS.map((level, index) => ({ key: index, style: place(index, FINISH) }));
export const GATE = place(GATE_LEVEL, GATE_COL);
export const LOCKS = REQUIRED.map((lane) => ({ key: lane, lane, name: LANES[lane] ?? '' }));
export const HUD = LANES.map((name, index) => ({ key: index, name, required: REQUIRED.includes(index), style: `--i: ${index}` }));

export const markOf = (marks: string, lane: number) => marks[lane] ?? '-';
export const isFixed = (game: Game, level: number) => game.fixed[level] === '1';
export const isStep = (name: string) => name.startsWith('ci-course-go') || name.startsWith('ci-course-wait');
export const springStyle = (game: Game) => place(game.homeLevels - 1, COLS - 1);
export const isHere = (game: Game, world: World, lane: number) => game.world === world && (lane === TEST ? levelOf(game.x) === GATE_LEVEL : levelOf(game.x) === lane);
export const lockOpen = (game: Game, lane: number) => game.cloud[lane] === '1';
export const gateOpen = (game: Game) => game.cloud[TEST] === '1';
export const stampStyle = (game: Game) => place(game.stamp, JOBS[game.stamp]?.tiles.indexOf('b') ?? 0);
export const ticked = (marks: string, level: number) => marks[level] === '1';
export const stampText = (game: Game) => `${JOBS[game.stamp]?.job ?? ''} failed`;

/** The left and right arrows walk, the up arrow and Space jump, Escape starts again. */
export function keyInput(event: KeyboardEvent): Input | 'restart' | '' {
	if (event.key === 'ArrowLeft') return 'left';
	if (event.key === 'ArrowRight') return 'right';
	if (event.key === 'ArrowUp' || event.key === ' ') return 'hop';
	if (event.key === 'Escape') return 'restart';
	return '';
}
