export class Animal {
	legs = 4;
	early = this.sound + '!';
	constructor(
		public sound: string,
		private readonly volume = 2,
	) {}
	speak(): string {
		return this.sound.repeat(this.volume);
	}
}

export class Dog extends Animal {
	tail = this.name + ' tail';
	constructor(
		readonly name: string,
		sound: string,
	) {
		const low = sound.toLowerCase();
		super(low, 1);
		this.name = this.name.toUpperCase();
	}
}
