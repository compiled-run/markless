import { pen, sprite } from '../home-devices-round/pen.ts';
import { seeded, type P } from '../ink/ink.ts';

const ink = '#382920', froth = '#fff6dc', bean = '#623727', coral = '#ed8359', gold = '#ffcb50';

function courier() {
	const p = pen(731);
	p.shape([[-12,2],[-32,-8],[-34,-7],[-28,1],[-33,2],[-31,5],[-16,9]], bean, 1.8);
	p.line([[-29,-4],[-16,3]],1, froth);
	p.line([[-15,2],[-29,3]],.95,coral);
	p.shape([[-9,-12],[-11,-21],[-7,-20],[-1,-15],[0,-23],[5,-20],[7,-12]],gold);
	p.shape([[-21,0],[-18,-8],[-11,-14],[-1,-17],[9,-16],[16,-12],[20,-5],[20,3],[17,10],[11,14],[4,16],[-6,16],[-14,12],[-19,7]],gold,2.3);
	p.shape([[-16,8],[-5,6],[7,4],[19,0],[18,7],[14,12],[6,15],[-3,15],[-12,12]],froth,0);
	p.shade([[-18,6],[-10,11],[0,13],[12,11],[6,15],[-7,15],[-16,11]],bean,2);
	p.shape([[18,-4],[23,-5],[30,-1],[22,3],[17,2]],coral,1.5);
	p.line([[18,0],[26,0],[30,-1]],1);
	p.oval(9,-5,8,9,froth,1.7);
	p.oval(11,-4,4.6,5.9,ink,0);
	p.dot(12,-7,1.6,froth);
	p.oval(0,4,4,2.1,coral,0);
	p.line([[-4,-12],[-1,-14],[3,-14]],1,froth);
	for (const x of [-3,4]) p.line([[x,15],[x+1,19],[x+4,19]],1.9);
	const wing = pen(763);
	wing.shape([[0,3],[-5,6],[-14,6],[-22,2],[-28,-6],[-23,-5],[-28,-13],[-22,-12],[-24,-18],[-17,-17],[-10,-14],[-4,-9],[0,-4]],'#b05a38',1.8);
	wing.shape([[-23,-17],[-16,-16],[-10,-13],[-4,-8],[-2,-4],[-10,-7],[-19,-11]],coral,0);
	wing.line([[-22,-12],[-17,-9],[-11,-7]],1.3,ink);
	wing.line([[-23,-5],[-18,-3],[-13,-2]],1.2,ink);
	wing.line([[-15,-13],[-10,-11],[-6,-7]],1.6,froth);
	wing.shade([[-20,0],[-2,2],[-6,5],[-14,6]],ink,2);
	const cup = pen(221);
	cup.shape([[-7,1],[7,1],[5,14],[-5,14]],froth,1.5);
	cup.shape([[-6,5],[6,5],[5,11],[-5,11]],coral,.9);
	cup.oval(0,8,1.8,2.2,bean,0);
	cup.box(-8.6,-1,17,3,1,ink,1);
	cup.line([[-6,-1],[5,-1]],.9,froth);
	return { bird:p.finish(), wing:wing.finish(), delivery:cup.finish() };
}

function cups() {
	const colors = [froth, '#f4af82', '#cd7355', '#ffdea1'];
	const p = pen(317);
	for (let i = 5; i >= 0; i--) {
		const y = i*35 + 6;
		const side = i%2 ? -1 : 1;
		const body = colors[i%4]!;
		p.oval(side*36,y+13,13,11,body,2.4);
		p.oval(side*37,y+12,6.6,5.3,'var(--handle)',1.5);
		p.shape([[-36,y],[36,y],[34,y+14],[28,y+26],[17,y+33],[16,y+36],[-16,y+36],[-17,y+33],[-28,y+27],[-34,y+16]],body,2.65);
		p.line([[-33,y+10],[-18,y+13],[7,y+14],[26,y+12],[34,y+10]],2.7,i%2 ? froth : coral);
		p.line([[-33,y+15],[-18,y+18],[8,y+19],[27,y+17],[32,y+15]],1.2,i%2 ? froth : coral);
		p.line([[-27,y+16],[-23,y+23],[-18,y+26]],2.5,'#fffaf0');
		p.shade([[30,y+6],[34,y+9],[29,y+24],[14,y+34],[-13,y+34],[-22,y+29],[2,y+30],[22,y+21]],bean,2.9);
		p.line([[-19,y+32],[2,y+33],[16,y+31]],1.3);
		p.oval(0,y,36,5.5,froth,2);
		p.oval(0,y+.7,31.5,3.5,bean,1);
		if (!i) p.line([[-17,y],[-6,y+1],[5,y-1],[14,y]],1.6,'#e7b78a');
	}
	return p.finish();
}

function sky() {
	const day = pen(182);
	day.oval(436,101,42,42,'var(--sun)',1.3,'var(--sun-edge)');
	for (let i=0;i<19;i++) {
		const theta=i*2*Math.PI/19;
		const point = (radius:number): P => [436+radius*Math.cos(theta),101+radius*Math.sin(theta)];
		day.line([point(48),point(53+i%3*3)],1.4,'var(--sun-edge)');
	}
	const night = pen(281);
	night.shape([[448,57],[433,67],[426,81],[426,99],[436,113],[451,120],[469,120],[479,114],[470,129],[457,139],[436,142],[418,137],[404,122],[398,105],[400,84],[411,69],[431,58]],'#ffe093',1.8);
	night.shade([[401,110],[418,130],[448,134],[458,131],[454,139],[430,141],[417,136]],bean,3);
	const rng = seeded(309);
	for(let i=0;i<32;i++) {
		const x=rng()*600, y=rng()*175, size=i%4===0?6:2;
		night.shape([[x,y-size],[x+1,y-1],[x+size*.7,y],[x+1,y+1],[x,y+size],[x-1,y+1],[x-size*.7,y],[x-1,y-1]],froth,0);
	}
	const cloud = pen(102);
	cloud.shape([[-51,0],[-47,-5],[-39,-7],[-32,-7],[-28,-14],[-19,-18],[-13,-18],[-8,-26],[0,-29],[11,-28],[20,-23],[24,-16],[33,-16],[40,-11],[42,-6],[51,-5],[56,0],[20,1],[0,0]],'var(--cloud)',1.15,'var(--horizon)');
	cloud.line([[-24,5],[12,5],[36,4]],1,'var(--horizon)');
	return {sun:day.finish(), moon:night.finish(), cloud:cloud.finish()};
}

function town() {
	const p = pen(72);
	const rng = seeded(972);
	for(let x=0; x<600; x+=30) {
		const y = 198 + Math.round(rng()*42);
		p.shape([[x,292],[x,y],[x+6,y],[x+6,y-8],[x+8,y-8],[x+8,y-23],[x+12,y-23],[x+12,y-8],[x+24,y-8],[x+24,y],[x+30,y],[x+30,292]],'var(--horizon)',0);
		for(const dy of [8,20]) for(const dx of [6,18]) p.line([[x+dx,y+dy],[x+dx,y+dy+6]],4,'var(--pane)');
	}
	const n = pen(156);
	const outline = 'var(--line)';
	for (let i = 0; i<8; i++) {
		const x = i*75, y = 239 + Math.round(rng()*27);
		n.box(x+50,y-31,9,28,1,'var(--roof)',1.4,outline);
		n.box(x+47,y-34,15,6,1,'var(--wall)',1.3,outline);
		n.shape([[x,y],[x+75,y],[x+75,304],[x,304]],'var(--wall)',1.6,outline);
		n.shape([[x-1,y],[x+10,y-20],[x+64,y-20],[x+76,y]],'var(--roof)',2,outline);
		n.shade([[x,y],[x+10,y-20],[x+46,y-20],[x+35,y]],outline,4.2);
		for (const offset of [8,30,52]) {
			n.box(x+offset,y+9,13,18,2,'var(--lit)',1.45,outline);
			n.line([[x+offset+6,y+9],[x+offset+6,y+26]],1.2,outline);
			n.line([[x+offset,y+15],[x+offset+13,y+15]],1.1,outline);
		}
		if (i%3===1) {
			n.line([[x+27,y-20],[x+27,y-48]],1.5,outline);
			for (const j of [31,39]) n.line([[x+15,y-j],[x+38,y-j-3]],1,outline);
		}
	}
	const floor = pen(768);
	floor.box(-4,288,608,22,1,'var(--ground)',1.6,ink);
	floor.line([[0,293],[602,293]],1.4,ink);
	for(let i=0;i<20;i++) floor.line([[i*30,294],[i*30-3,304]],1,bean);
	return {far:p.finish(),near:n.finish(),floor:floor.finish()};
}

export function drawings() {
	return sprite({ ...courier(), cups:cups(), ...sky(), ...town() });
}
