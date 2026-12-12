/** A vector shaped like a 3D maths library's: methods change `this` and return it, and the module keeps a scratch vector. */
export class Vec3 {
	x: number;
	y: number;
	z: number;
	constructor(x = 0, y = 0, z = 0) {
		this.x = x;
		this.y = y;
		this.z = z;
	}
	set(x: number, y: number, z: number) {
		this.x = x;
		this.y = y;
		this.z = z;
		return this;
	}
	copy(v: Vec3) {
		return this.set(v.x, v.y, v.z);
	}
	clone() {
		return new Vec3(this.x, this.y, this.z);
	}
	add(v: Vec3) {
		return this.set(this.x + v.x, this.y + v.y, this.z + v.z);
	}
	sub(v: Vec3) {
		return this.set(this.x - v.x, this.y - v.y, this.z - v.z);
	}
	subVectors(a: Vec3, b: Vec3) {
		return this.set(a.x - b.x, a.y - b.y, a.z - b.z);
	}
	multiplyScalar(s: number) {
		return this.set(this.x * s, this.y * s, this.z * s);
	}
	length() {
		return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
	}
	setLength(length: number) {
		return this.multiplyScalar(length / (this.length() || 1));
	}
	distanceTo(v: Vec3) {
		return scratch.subVectors(this, v).length();
	}
	toArray() {
		return [this.x, this.y, this.z];
	}
}

const scratch = new Vec3();
