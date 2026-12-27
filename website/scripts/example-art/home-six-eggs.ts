import { arc, butter, coral, espresso, jade, milk, oat, pen, rust } from './home-six-pen.ts';
import { pathOf, stroke, type P } from '../../components/figures/ink/ink.ts';

{
	const { oval, line, brush, shape, shade, box, ground, save } = pen(781);
	ground(141, 219, 117, 12);
	shape([[206,164],[286,117],[304,124],[307,133],[229,190]], '#626263');
	shape([[237,149],[283,119],[296,116],[305,121],[305,130],[300,137],[248,166]], rust);
	oval(292,128,5.5,3.5,milk);
	line([[246,147],[280,125]],2,oat);
	box(66,205,84,223,5,espresso);
	box(183,205,201,223,5,espresso);
	box(31,173,236,216,11,coral,2.5);
	box(39,181,229,192,5,rust,0);
	shade([[31,192],[57,209],[216,210],[235,200],[230,216],[35,216]]);
	for (const x of [54,66,78,90,177,189,201,213]) line([[x,200],[x,205]],3);
	oval(134,203,18,11,espresso);
	oval(134,201,15,10,milk);
	line([[134,201],[140,194]],3,rust);
	shape([[21,151],[245,151],...arc(133,153,112,40,0,180)],'#494247',2.3);
	shade([...arc(133,153,111,40,0,179),...arc(133,149,110,35,179,0)]);
	oval(133,149,112,37,'#92867a',2);
	oval(133,149,107,33,espresso);
	oval(133,155,97,25,'#55494a',0);
	brush([[47,153],[70,141],[106,136]],1.8,'#b2a194');
	for (const [x,y,r] of [[52,158,3],[62,153,2],[195,153,3],[207,143,2],[220,156,2]] as const) oval(x,y,r,r*.67,oat,0);
	save('skillet');
}

{
	const { s, blob, oval, brush, eye, shade, shine, line, save } = pen(790);
	blob([[61,5],[82,13],[103,46],[109,79],[101,101],[80,115],[49,117],[23,105],[13,79],[19,48],[39,15]], '#f7d6a8',2.5);
	blob([[30,100],[53,104],[79,92],[96,67],[96,31],[107,64],[103,95],[85,110],[56,116]],'#eaa575',0);
	shade([[20,97],[39,104],[67,111],[87,101],[103,84],[95,105],[73,115],[42,113]]);
	brush([[28,50],[36,30],[49,18]],5,milk);
	for(const [x,y,r] of [[75,23,2],[81,31,3],[67,31,1],[29,86,1.6],[39,89,2.4],[90,83,2.8],[84,91,1.2]] as const) oval(x,y,r,r*.8,rust,0);
	for(const x of [43,78]) {
		eye(x,60,5);
		oval(x+(x<60?-6:6),71,8,4,coral,0);
	}
	brush([[55,68],[60,65],[65,68]],1.9);
	line([[53,6],[61,14],[55,25],[66,31],[67,38]],1.8);
	shine(12,28,7);shine(113,16,5);
	const crack: P[] = [[0,84],[21,84],[31,91],[42,80],[53,89],[66,81],[77,90],[88,82],[99,89],[110,82],[124,82]];
	const shell = s.wash;
	function half(edge: P[], end: number) {
		const mask = pathOf([...edge,[124,end],[0,end]],true);
		return `<clipPath id="cut"><path d="${mask}"/></clipPath><g clip-path="url(#cut)">${shell}</g>`;
	}
	s.wash = half(crack,0);
	save('shell',124,122);
	const lip: P[] = crack.map(([x,y])=>[x,y-2]);
	s.wash = half(lip,122);
	line(lip.slice(1,-1),1.6);
	save('shell-base',124,122);
}
{
	const { s, oval, blob, shade, brush, line, shine, save } = pen(791);
	blob([[44,149],[57,136],[83,135],[108,118],[149,120],[167,131],[211,136],[221,149],[208,156],[183,158],[154,168],[126,165],[100,173],[72,161],[48,158]],milk,2);
	shade([[60,156],[99,167],[141,159],[178,156],[172,161],[96,171]]);
	const white = s.wash;
	s.wash = '';
	oval(135,127,48,30,'#f29535',1.6);
	oval(133,123,46,27,butter,0);
	const rim = stroke(arc(133,123,46,27,189,351,32), {seed: 42,w: 2.1,wobble: .24});
	s.wash += `<style>@media (prefers-color-scheme:dark){.rim{display:none}}</style><path class="rim" fill="${espresso}" d="${rim}"/>`;
	brush([[108,108],[123,102],[136,101]],3.8,milk);
	brush([[127,137],[135,141],[145,135]],2.3);
	for (const x of [92,137]) {
		blob([[x,113],[x+37,112],[x+33,128],[x+15,131],[x+4,126]],espresso);
		line([[x+16,114],[x+9,124]],2.5,milk);
		line([[x+21,114],[x+14,125]],1,milk);
	}
	line([[88,113],[181,113]],3);
	save('sunny');
	s.wash = white;
	for(const x of [63,90,169,201]) brush([[x,120],[x-5,110],[x+3,97],[x-1,87]],1.7,rust);
	shine(84,82,9);shine(186,68,11);shine(205,99,6);
	for (const [x,y] of [[78,143],[97,152],[179,148],[201,145]] as const) oval(x,y,2.1,1,jade,0);
	save('white');
}
