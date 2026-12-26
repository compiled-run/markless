import { writeFileSync } from 'node:fs';
import { arc, blue, butter, coral, espresso, jade, milk, oat, pen, rust, type P } from './home-six-pen.ts';

type Pen = ReturnType<typeof pen>;
const rose = '#f29c91', sky = '#b4ddd2', white = '#fff9e9', navy = '#42415b', leaf = '#93b56d';

function moon(p: Pen) {
	p.oval(159,108,97,95,navy,1.5);
	p.oval(215,58,22,22,butter,1);
	p.oval(208,51,18,18,navy,0);
	for (const [x,y,r] of [[98,63,6],[136,33,4],[251,105,4],[171,45,3],[114,50,2],[78,103,3],[193,27,2],[227,89,2]] as const) p.spark(x,y,r,milk);
}

function catchOfTheDay(p: Pen, step: number) {
	const {oval, shape, shade, line, brush, eye, blob, shine} = p;
	moon(p);
	oval(159,177,145,27,blue,1.4);
	shade(arc(159,177,142,24,2,178),3);
	oval(200,177,82,11,sky,1);
	const y = [183,146,119,86][step]!;
	const bob = [169,144,109,65][step]!;
	brush([[87,135],[107,72],[147,36],[193,39],[214,54]],4,oat);
	brush([[86,134],[106,71],[147,34],[193,37],[214,52]],1);
	line([[214,53],[221,bob]],1,milk);
	oval(221,bob,6,9,coral);
	oval(221,bob-4,5,4,milk,0);
	if (step===1) {
		for (const x of [205,237]) {
			oval(x,166,13,14,coral);oval(x,166,10,11,white);eye(x-1,162,6);
			brush([[x-12,177],[x,179],[x+13,176]],2,jade);
		}
	} else if (step>1) {
		for (const side of [-1,1]) {
			const x=221+side*30;
			const tentacle: P[]=[[x,172],[x+side*16,156],[x+side*23,y+30],[x+side*37,y+31],[x+side*36,y+42]];
			brush(tentacle,14);
			brush(tentacle,10,coral);
			for (let i=0;i<3;i++) oval(x+side*(15+i*3),153+i*7,2,2,milk,0);
		}
		blob([[175,174],[178,y+30],[192,y+6],[220,y],[250,y+10],[266,y+35],[260,173],[247,167],[233,175],[218,168],[204,178],[192,167]],coral,2);
		for(const x of [205,236]) {
			oval(x,y+24,11,13,white,1.4); eye(x-3,y+22,6);
		}
		oval(221,y+42,10,9,rose);
		oval(221,y+42,5,4,espresso,0);
		oval(194,y+13,6,3,milk,0);
		for (const x of [169,278]) brush([[x-6,164],[x-3,154],[x,153],[x+5,161]],2,jade);
	}
	shape([[29,154],[157,154],[128,184],[57,184]],rust,2);
	shade([[39,162],[138,161],[126,183],[59,183]]);
	for (const x of [64,92,120]) oval(x,171,6,6,butter,1);
	blob([[54,154],[56,125],[70,113],[91,114],[103,154]],butter);
	shape([[47,101],[45,76],[64,89],[86,88],[102,74],[103,105]],oat);
	oval(75,108,32,23,oat,2);
	oval(82,116,16,10,white,0);
	eye(68,104,4);eye(93,103,4);
	shape([[78,110],[86,110],[82,114]],espresso,0);
	brush([[77,115],[82,118],[86,115]],1.2);
	for(const i of [0,5]) line([[35,111+i],[57,109+i]],1);
	oval(75,88,32,5,milk);
	shape([[54,85],[59,71],[90,71],[94,86]],butter);
	line([[57,81],[93,82]],3,rust);
	oval(99,135,10,7,oat);oval(84,147,9,6,oat);
	p.box(28,150,158,160,5,milk);
	for (const x of [42,121,261]) brush([[x-13,190],[x,193],[x+12,189]],1.3,jade);
	if(step===3){shine(272,95,9); shine(158,123,5)}
}

function scoops(p: Pen, step: number) {
	const {oval,brush,shape,shade,eye,blob,spark} = p;
	p.ground(152,204,76,7);
	shape([[113,126],[198,126],[158,207]],oat,2);
	shade([[116,128],[194,128],[158,201]],8,.81);
	shade([[116,128],[194,128],[158,201]],8,-.81);
	shade([[117,129],[137,129],[158,199]],2.6);
	p.box(109,124,201,139,4,butter);
	for (let k=1;k<=step;k++){
		const x=155+(k===2?-7:3), y=148-38*k;
		const color=[milk,rose,sky,'#b47c60'][k]!;
		blob([[x-43,y+11],[x-38,y-8],[x-24,y-22],[x+3,y-27],[x+29,y-19],[x+40,y-5],[x+42,y+8],[x+48,y+16],[x+41,y+21],[x+31,y+17],[x+17,y+24],[x+4,y+18],[x-10,y+22],[x-26,y+16],[x-43,y+21],[x-50,y+16]],color,1.9);
		shade([[x-38,y-7],[x-23,y+7],[x+29,y+14],[x+8,y+17],[x-17,y+17],[x-39,y+13]],3);
		brush([[x+15,y-19],[x+26,y-14],[x+31,y-8]],3,white);
		for (const i of [-1,1]) {
			oval(x+i*17,y,7,8,milk,0);
			eye(x+i*17+1,y-1,4);
			oval(x+i*27,y+7,5,3,coral,0);
		}
		brush([[x-6,y+3],[x,y+7],[x+6,y+3]],1.7);
	}
	const x=[209,220,204,204][step]!, y=[76,41,23,15][step]!;
	if(!step){
		oval(151,99,40,26,rose,2);
		eye(143,94,4);eye(166,94,4);brush([[148,98],[154,103],[161,97]]);
		brush([[153,121],[181,120],[218,85],[238,56]],12);
		brush([[153,121],[181,120],[218,85],[238,56]],8,blue);
		brush([[202,100],[235,59]],12,rust);
		p.shine(91,91,8);
	}else{
		for(let i=0;i<7;i++)p.line([[x-58+i*6,y+i%3*4],[x-55+i*6,y+i%3*4+3]],2,[coral,butter,milk][i%3]);
	}
	for(const [sx,sy,r] of [[74,134,8],[233,121,6],[88,61,4],[210,35,7]] as const)spark(sx,sy,r,butter);
	if(step===3){
		oval(155,15,10,9,rust);oval(152,12,3,2,milk,0);brush([[158,11],[164,5],[171,4]]);
	}
}

function band(p: Pen, step: number) {
	const {oval,brush,box,blob,shade,line,eye} = p;
	p.ground(160,192,128,11);
	oval(162,176,122,21,leaf,2);
	shade(arc(162,176,120,19,10,167),3.4);
	for(const i of [1,-1,0]){
		const x=160+90*i, y=i===0?112:134;
		const color=i===0?leaf:i===1?coral:blue;
		const playing=step>=(i===0?1:i===1?3:2);
		const s=i===0?1:.72;
		for(const side of [-1,1])oval(x+side*30*s,y+43*s,22*s,17*s,color);
		oval(x,y+40*s,36*s,34*s,color);
		oval(x,y+45*s,24*s,26*s,milk,1.2);
		blob([[x-50*s,y],[x-39*s,y-26*s],[x,y-35*s],[x+39*s,y-28*s],[x+49*s,y+3*s],[x+27*s,y+19*s],[x-30*s,y+17*s]],color,2);
		for (const side of [-1,1]){
			const ax=x+side*27*s, ay=y-32*s;
			oval(ax,ay,21*s,21*s,color,1.6);
			oval(ax,ay,15*s,16*s,white,1);
			if(playing)eye(ax+2,ay-3,8*s); else brush([[ax-8*s,ay],[ax,ay+3*s],[ax+8*s,ay]],2);
			oval(x+side*34*s,y,7*s,4*s,rose,0);
			oval(x+side*30*s,y+61*s,15*s,6*s,color);
		}
		if(playing){
			oval(x,y,19*s,13*s,espresso);oval(x,y+6*s,12*s,5*s,rose,0);
			const u=x+(i===-1?-17:16),v=y-77*s;
			oval(u,v,7,5,navy,1);line([[u+5,v],[u+6,v-21],[u+19,v-16]],3,navy);p.shine(u-24,v-5,7);
		}else brush([[x-23*s,y-2],[x,y+5],[x+23*s,y-3]],2);
	}
	box(136,186,185,193,3,navy);line([[161,186],[161,143]],4);oval(161,136,10,13,navy);
	for(const k of [-6,-2,2,6])line([[155,136+k],[167,136+k]],1,sky);
	for (const x of [31,283]) {
		brush([[x,178],[x+2,123],[x-4,86]],3,jade);
		oval(x-5,81,5,18,rust);
	}
}

function visitors(p: Pen, step: number) {
	const {oval,shape,brush,eye,line,box,shade} = p;
	moon(p);
	oval(160,187,137,19,leaf,2);
	shade(arc(160,187,134,16,0,180),3);
	for(const x of [42,71,226,252]){
		box(x,145,x+8,184,2,oat);
		box(x-5,156,x+24,163,2,oat);
	}
	if(step){
		shape([[132,70],[186,70],[217,183],[110,183]],'#f8e696',.4);
		oval(162,182,55,10,'#ffecb0',.4);
		for(const side of [-1,1])for(let i=0;i<3;i++){
			const x=160+side*(32+i*8),y=89+i*36;
			line([[x,y],[x+side*3,y+15]],1,rust);
		}
	}
	const y=[153,139,124,107][step]!;
	for(const x of [135,150,177,192]) {
		box(x,y+9,x+8,y+33,3,milk);box(x,y+26,x+8,y+34,2,espresso);
	}
	brush([[137,y-10],[115,y-14],[106,y-1],[98,y-7]],2);
	oval(158,y,38,24,milk,2);
	oval(147,y-5,12,14,navy,0);oval(165,y-15,7,8,navy,0);
	for(const sign of [-1,1]){
		oval(191+sign*24,y-17,11,5,espresso);
		shape([[191+sign*18,y-14],[191+sign*19,y-35],[191+sign*8,y-19]],butter);
	}
	oval(191,y-2,25,25,milk,2);
	oval(204,y-9,10,11,navy,0);
	for(const x of [181,203]){oval(x,y-7,6,7,white,0);eye(x,y-9,4)}
	oval(192,y+9,20,11,rose);oval(185,y+8,2,3,rust,0);oval(199,y+8,2,3,rust,0);
	oval(160,49,47,44,sky,2);
	oval(160,40,27,21,leaf);
	for(const x of [149,172])eye(x,38,6);
	brush([[155,45],[160,48],[165,45]]);
	brush([[125,35],[133,20],[148,13]],3,white);
	oval(160,65,61,15,jade);
	oval(160,56,69,15,blue,2);
	for(const x of [108,133,160,187,212])oval(x,58,6,5,step?butter:milk);
	p.shine(70,76,9);p.shine(259,47,5);
}

function train(p: Pen, step: number) {
	const {box,oval,shape,brush,line,shade,eye}=p;
	const x=141-step*15;
	oval(239,56,32,32,butter,1.4);
	for(const [u,v] of [[90,50],[270,80]] as const){
		p.blob([[u-40,v],[u-28,v-7],[u-18,v-8],[u-4,v-23],[u+10,v-20],[u+18,v-12],[u+35,v-7],[u+39,v],[u+6,v+2]],white,1);
	}
	p.ground(160,195,142,11);
	box(12,183,308,190,3,oat);
	for(let i=27;i<=300;i+=22)line([[i,186],[i+10,195]],3,rust);
	const wheel=(u:number,r:number)=>{
		oval(u,182-r,r,r,navy);
		oval(u,182-r,r*.69,r*.69,coral);
		oval(u,182-r,r*.24,r*.24,milk);
	};
	for(let i=0;i<=step;i++){
		const u=x+58*i;
		if(i>0){
			line([[u-36,154],[u-12,154]],6);
			box(u-25,105,u+26,162,4,[jade,coral,butter,blue][i]!);
			box(u-20,110,u+21,140,4,milk);
			box(u-28,99,u+29,108,3,rust);
			wheel(u-13,10);wheel(u+14,10);
			shade([[u+2,161],[u+25,138],[u+25,161]]);
		}else{
			shape([[x-58,146],[x-90,176],[x-38,176]],coral,2);
			box(x-75,122,x-5,157,10,jade);box(x-78,119,x-66,160,5,blue);
			box(x-22,89,x+27,160,3,rust);box(x-17,95,x+22,133,4,milk);
			box(x-29,81,x+33,92,4,coral);
			shape([[x-56,122],[x-62,93],[x-39,93],[x-45,122]],navy);
			box(x-65,90,x-36,97,3,coral);
			for(let k=0;k<3;k++)oval(x-51+k*10,78-k*16,6+k*3,5+k*3,milk,1);
			box(x-73,149,x+28,160,3,coral);wheel(x-52,13);wheel(x-5,21);
			line([[x-53,168],[x-2,162]],6);line([[x-53,168],[x-2,162]],3,oat);
		}
		const v=i?130:120;
		const fur=[oat,white,rose,leaf][i]!;
		for(const side of [-1,1]){
			const a=u+side*10;
			if(i===1)oval(a,v-21,5,13,fur);
			else if(i===0)oval(a+side*3,v-11,6,10,rust);
			else oval(a,v-11,5,6,fur);
		}
		oval(u,v-3,15,13,fur,1.4);eye(u-7,v-4,2.6);eye(u+4,v-4,2.6);
		brush([[u-5,v+1],[u-2,v+4],[u+2,v+1]],1);
	}
	if(!step){p.shine(205,130,9);p.shine(230,115,5)}
}

function photo(p: Pen, step: number) {
	const {box,oval,shade,blob,line,eye,brush,shine} = p;
	p.ground(161,197,116,10);
	brush([[66,117],[30,97],[20,130],[49,182],[67,167]],9,rust);
	box(59,89,259,191,14,rust);box(55,83,255,185,14,coral,2.2);
	shade([[57,154],[125,183],[64,183]]);
	box(55,100,255,152,3,milk);
	box(74,72,111,86,4,butter);
	box(210,110,243,132,5,navy);
	box(214,113,240,129,3,blue,1);line([[219,125],[227,116]],2,milk);
	oval(84,126,13,13,rust);oval(84,123,11,11,coral);oval(81,119,4,2,milk,0);
	oval(155,123,50,50,navy,2);
	oval(155,122,44,44,white,1);
	oval(155,122,38,38,jade,2);
	oval(155,122,31,31,navy);
	oval(143,111,10,8,white,0);oval(157,102,4,3,white,0);
	shade([[140,150],[176,120],[184,129],[171,147]],3,-.7,sky);
	for(const [i,c] of [butter,rose,blue].entries())box(212+i*8,154,219+i*8,184,0,c,.4);
	box(120,72,204,84,4,espresso);
	if(step) {
		const y=68-step*19;
		box(126,y,198,79,2,white);
		box(132,y+5,192,74,2,navy);
		if(step===1)oval(162,65,16,7,'#80738c',0);
		if(step===2){
			oval(162,54,22,17,'#80738c',0);
			oval(154,51,4,5,milk,0);oval(171,51,4,5,milk,0);
		}
		if(step===3){
			const h=y+28;
			blob([[140,h+12],[141,h-7],[150,h-15],[164,h-17],[179,h-11],[185,h+13],[176,h+10],[168,h+15],[158,h+9],[150,h+14]],white,1.2);
			eye(154,h-3,3);eye(171,h-3,3);
			oval(163,h+3,3,4,espresso,0);
			oval(147,h+1,4,2,rose,0);oval(179,h+1,4,2,rose,0);
		}
	}
	shine(82,43,11);shine(99,32,5);shine(230,50,7);
	if(step===3){shine(269,95,10);shine(51,73,7)}
}

for (const [name, draw] of Object.entries({ catch: catchOfTheDay, scoops, band, visitors, train, photo })) {
	const frames = Array.from({length:4}, (_, step) => {
		const p = pen(410);
		draw(p,step);
		return `<g transform="translate(${step * 320} 0)">${p.s.wash}</g>`;
	});
	const file = new URL(`../../public/examples/ink/reading-${name}.svg`,import.meta.url);
	writeFileSync(file,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 216">${frames.join('')}</svg>`);
}
