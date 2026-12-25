import { dark, gold, honey, ink, kraft, lid, pen, sheet, sleeve, sprite } from './pen.ts';

export function dive() {
	const p=pen(903);
	p.cast(62,158,43,8);
	for(const x of [26,64]) p.box(x,94,9,65,3,kraft,1.3);
	p.shade([[64,100],[73,100],[72,154],[65,154]],ink,2);
	for(const y of [113,129,145])p.box(35,y,29,5,1,lid,.85);
	p.oval(245,154,100,16,kraft,1.15);
	p.oval(245,151,98,14,sheet,1.1);
	for(const x of [180,221,272,305]){
		p.line([[x-12,153],[x,151],[x+11,154],[x+22,152]],1.1);
		p.line([[x-8,157],[x+13,156]],.65);
	}
	for(const x of [152,333,341]) p.line([[x,146],[x-3,130],[x-8,124],[x-1,130],[x+3,140],[x+8,127]],1.65);
	const b=pen(55);
	b.box(14,91,126,9,2,sleeve,1.35);
	b.shade([[16,96],[139,96],[139,100],[16,100]],dark,1.6);
	b.dot(29,95,2);
	const d=pen(56);
	d.oval(105,88,8,3,sleeve,1);
	d.oval(117,88,8,3,sleeve,1);
	d.shape([[75,58],[89,65],[114,55],[129,61],[127,76],[115,85],[95,85],[82,78]],honey,1.3);
	d.shade([[86,77],[116,78],[128,64],[121,80],[104,86]],ink,1.9);
	d.oval(120,48,18,18,gold,1.4);
	d.shape([[132,50],[150,49],[145,56],[133,57]],sleeve,1);
	d.dot(125,45,3);
	d.dot(124,44,1,sheet);
	d.shape([[85,68],[103,65],[111,70],[106,77],[96,76]],gold,1);
	d.line([[112,34],[107,27],[118,32],[117,25],[123,31]],1.4);
	const s=pen(60);
	s.shape([[193,151],[178,129],[211,142],[202,105],[235,134],[260,104],[258,141],[290,130],[277,151]],sheet,1.3);
	for(const [x,y] of [[184,115],[209,92],[251,92],[277,109],[301,122]] as const) s.oval(x,y,3,5,kraft,1.15);
	const ring=pen(63);
	ring.oval(0,150,30,10,sleeve,1.45);
	ring.oval(0,151,21,5,sheet,1.2);
	ring.line([[-18,145],[-12,143],[-7,143]],4,sheet);
	ring.line([[8,143],[12,143],[17,145]],4,sheet);
	const rim=pen(64);
	rim.shape([[-30,150],[-21,154],[-7,156],[9,156],[22,153],[30,150],[29,156],[17,161],[0,163],[-18,161],[-28,157]],sleeve,1.3);
	for(const x of [-14,14]) rim.line([[x,156],[x+Math.sign(x)*2,161]],8,sheet);
	rim.line([[-27,155],[-17,159],[0,161],[17,159],[28,155]],.76);
	const aim=pen(67);
	aim.oval(0,151,6,3,gold,1.4);
	aim.shape([[-6,131],[6,131],[0,142]],honey,1.3);
	const point=pen(68);
	point.dot(0,0,2.2,ink);
	const tally=pen(70);
	tally.mark(322,25,18,13);
	return sprite({pond:p.finish(),board:b.finish(),duck:d.finish(),splash:s.finish(),ring:ring.finish(),rim:rim.finish(),aim:aim.finish(),point:point.finish(),tally:tally.finish()});
}

export function puppy() {
	const p=pen(72);
	p.cast(182,152,108,13);
	p.box(41,135,276,17,4,kraft,1.4);
	p.cross([[230,135],[314,137],[315,150],[199,150]],ink,2.3);
	p.oval(182,147,19,18,honey,1.3);
	p.oval(182,146,14,14,'',.85);
	const ears=pen(75);
	for(const side of [-1,1]){
		const x=180+side*53;
		ears.shape([[x,49],[x+side*22,40],[x+side*42,57],[x+side*50,108],[x+side*38,125],[x+side*19,121],[x,94]],sleeve,1.6);
		ears.cross([[x+side*24,110],[x+side*50,91],[x+side*42,120],[x+side*30,124]],ink,2.6);
	}
	const face=pen(78);
	face.oval(180,82,72,60,kraft,1.5);
	face.shape([[144,31],[166,23],[187,23],[196,29],[183,43],[168,72],[148,87],[129,78],[119,61],[129,45]],sleeve,1.2);
	face.oval(180,109,44,31,sheet,1.15);
	for(const side of [-1,1]){
		const x=180+side*28;
		face.oval(x,71,10,12,dark,1);
		face.dot(x-3,67,3.6,sheet);
		face.line([[x-8,53],[x,49],[x+8,53]],1.6);
		face.oval(180+side*69,138,23,14,kraft,1.3);
		for(const offset of [-7,4]) face.line([[180+side*69+offset,150],[180+side*69+offset,141]],1.45);
		for(let i=0;i<3;i++) face.dot(180+side*(22+i*4),105+i%2*5,1.2);
	}
	face.oval(180,95,17,11,dark,1.1);
	face.oval(175,91,6,2.5,sheet,0);
	face.line([[180,105],[180,115],[173,119],[165,117],[161,113]],1.5);
	face.line([[180,115],[188,119],[195,117],[199,113]],1.5);
	face.line([[165,25],[166,15],[179,21],[185,12],[190,24]],1.3);
	const bark=pen(82);
	bark.oval(180,121,14,13,dark,1);
	bark.oval(181,128,10,9,sleeve,1);
	for(const x of [56,292]){
		bark.line([[x,68],[x+14,74]],2.4);
		bark.line([[x-4,82],[x+14,82]],2.4);
		bark.line([[x,98],[x+13,90]],2.4);
	}
	return sprite({desk:p.finish(),ears:ears.finish(),face:face.finish(),bark:bark.finish()});
}

export function bank() {
	const p=pen(92);
	p.cast(224,153,100,12);
	for(const x of [166,251]) p.box(x,121,23,30,6,sleeve,1.5);
	p.line([[291,97],[310,96],[320,84],[317,75],[309,77],[309,86],[322,87],[330,79]],3.5);
	p.oval(217,97,84,48,sleeve,1.7);
	p.cross([[201,143],[256,126],[287,102],[297,83],[292,120],[258,140]],ink,2.4);
	p.shape([[155,65],[162,39],[181,60],[170,79]],sleeve,1.4);
	p.shade([[158,64],[163,45],[173,58]],ink,2);
	p.oval(139,104,17,19,sleeve,1.4);
	p.oval(132,104,12,17,kraft,1.2);
	for (const x of [128,136])p.oval(x,104,2,4,dark,.7);
	p.dot(161,88,3.6);
	p.line([[177,110],[173,116],[165,117]],1.35);
	p.box(204,55,42,5,2,ink,0);
	p.oval(227,97,37,24,kraft,1.25);
	p.oval(227,97,32,20,'',.8);
	const coin=pen(98);
	coin.oval(65,76,26,26,honey,1.3);
	coin.oval(62,74,25,25,gold,1.45);
	coin.oval(62,74,20,20,'',.9);
	coin.shade([[68,98],[85,80],[91,76],[86,94]],ink,1.6);
	return sprite({ pig:p.finish(),coin:coin.finish() });
}
