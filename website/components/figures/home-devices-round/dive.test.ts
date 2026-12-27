import { expect, it } from 'vitest';
import { aim, begin, finish, launch, opening, pull, targetAt } from './dive.ts';

it('converts pulls down or back into longer flights and keeps the duck in the pond', () => {
	const held = begin(opening, {x:100, y:80});
	const short = pull(held, {x:100, y:92});
	const far = pull(held, {x:100, y:128});
	expect(short.aim).toBeLessThan(far.aim);
	expect(pull(held,{x:52,y:80}).aim).toBe(far.aim);
	expect(pull(held,{x:100,y:600}).aim).toBe(319);
	expect(launch(far).aim).toBe(far.aim);
	expect(finish(launch(short)).result).toBe('Short!');
	expect(finish(launch(far)).result).toBe('Too far!');
});

it('moves the ring only after landing, keeps each game separate, and accepts taps and arrow keys', () => {
	const tapped = begin(opening,{x:targetAt(0),y:147});
	const inAir = launch(tapped);
	expect(inAir.score).toBe(0);
	expect(inAir.shots).toBe(1);
	const landed = finish(inAir);
	expect(landed.score).toBe(1);
	expect(landed.result).toBe('Bullseye!');
	expect(targetAt(1)).not.toBe(targetAt(0));
	expect(finish(landed)).toBe(landed);
	expect(launch(inAir)).toBe(inAir);
	expect(opening.score).toBe(0);
	let next = landed;
	for(let i=0;i<10;i++) next=aim(next,5);
	expect(finish(launch(next)).score).toBe(2);
});
