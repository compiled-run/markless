import { sheet, svg, write, YELLOW } from './kit.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { hatch, outline, pathOf, stroke, type P } from '../../components/figures/ink/ink.ts';
import { curve } from '../../components/figures/conditionals2/pen.ts';

const ink = '#302b30';
const white = '#fff9e9';
const green = '#97d575';
const chin = '#d5e599';
const s = sheet(73952);
const path = (d: string, colour: string) => {
	s.wash += `<path fill="${colour}" d="${d}"/>`;
};
function mark(points: P[], width = 1.4, colour = ink) {
	path(stroke(points, { seed: s.seed++, w: width, wobble: 0.32, over: 0.32 }), colour);
}
function form(points: P[], colour: string, width = 1.65) {
	path(pathOf(points, true), colour);
	if (width) path(outline(points, { seed: s.seed++, w: width, heavy: 0.65, wobble: 0.39, over: 0.2 }), ink);
}
function shade(points: P[], gap = 2.2) {
	const d = hatch(points, -0.73, gap, s.seed++, { cluster: 4, skip: 0.22 });
	s.wash += `<path d="${d}" fill="none" stroke="${ink}" stroke-width=".64" opacity=".72"/>`;
}
function glint(x: number, y: number, size: number) {
	form([[x, y-size], [x+2, y-2], [x+size*.75,y], [x+2,y+2], [x,y+size], [x-2,y+2], [x-size*.75,y], [x-2,y-2]], YELLOW, 1.1);
}
function tooth(x: number, y: number, width: number, height: number) {
	const left = x - width / 2;
	const right = x + width / 2;
	const bottom = y + height;
	const enamel = curve([[left+3, bottom], [left+1, y+height*.55], [left+4, y+5], [x, y], [right-4, y+4], [right-1, y+height*.5], [right-3, bottom], [x, bottom+1], [left+3,bottom]]);
	form(enamel, white, 1.9);
	mark(curve([[left+4,bottom-6], [x,bottom-4], [right-4,bottom-7]]), 3.5, '#c4d5de');
}
function head(pose: 'waiting' | 'ouch' | 'grin') {
	const sore = pose === 'ouch';
	const open = pose === 'waiting';
	const happy = pose === 'grin';
	const y = open ? 0 : sore ? 48 : 34;
	const face = (points: P[]) => curve(points.map(([x, top]) => [x, top + y]));
	const side = (sign: number, points: P[]) => curve(points.map(([x, top]) => [120 + x * sign, top + y]));
	const jaw = curve([[22,104], [38,69], [119,47], [203,72], [218,109], [211,159], [192,189], [144,200], [90,200], [46,190], [26,164], [22,104]]);
	s.wash += `<path class="h" d="${hatch(ellipse(120,198,85,8), -0.65, 2.2, s.seed++)}"/>`;
	form(jaw, green, 2.1);
	form(curve([[32,146], [62,133], [183,134], [209,148], [198,181], [151,197], [86,197], [45,185], [32,146]]), chin, 1.7);
	shade(curve([[42,177], [73,189], [153,192], [199,172], [187,189], [130,198], [70,195], [42,177]]));
	if (open) {
		form(curve([[27,86], [122,57], [211,86], [205,145], [178,171], [112,174], [57,170], [33,146], [27,86]]), '#ae505a');
		form(curve([[37,91], [104,69], [197,85], [190,139], [165,154], [84,157], [48,145], [37,91]]), '#603441');
		form(curve([[53,152], [63,137], [100,124], [120,127], [149,124], [179,141], [179,156], [123,172], [61,165], [53,152]]), '#f58086');
		mark(curve([[115,127], [121,132], [121,140]]));
		form(curve([[33,151], [66,157], [119,164], [176,157], [206,147], [190,174], [134,183], [71,180], [43,169], [33,151]]), '#f5a594');
	} else if (happy) {
		form(curve([[32,130], [117,120], [207,133], [174,169], [116,180], [64,167], [32,130]]), '#603441');
		for (let n = 0; n < 4; n++) tooth(66+36*n, 138 - (n===0||n===3?6:0), 36, 34);
	} else {
		mark(curve([[30,150], [78,161], [120,167], [164,160], [213,154]]), 3.3);
		for (const x of [51, 168]) form([[x,155], [x+6,136], [x+16,154], [x+9,160]], white);
	}
	for (const sign of [-1,1]) {
		const x = 120 + sign*34;
		form(ellipse(x, y+44, 34, 38), green, 2);
		if (happy) {
			mark(side(sign, [[17,37], [27,27], [39,26], [51,36]]), 3.3);
			mark(side(sign, [[18,39], [29,35], [43,38]]), 1.1);
			glint(120+sign*82, y+31, 11);
			glint(120+sign*96, y+18, 6);
		} else if (sore) {
			mark(side(sign, [[51,22], [23,33], [48,39]]), 3.8);
			mark(side(sign, [[14,23], [28,16], [40,12]]), 2.2);
			form(side(sign, [[72,28], [87,25], [87,31], [79,36], [72,28]]), '#89d9f3', 1.3);
			form(side(sign, [[78,4], [87,-16], [102,-17], [94,-6], [108,-7], [85,15], [89,2], [78,4]]), YELLOW);
		} else {
			form(ellipse(x, y+44, 23, 27), white);
			form(ellipse(x-sign*5, y+51, 11, 16), ink, 0);
			form(ellipse(x-sign*5-3, y+43, 3.2, 4), white, 0);
			mark(side(sign, [[23,13], [34,9], [42,11]]), 2);
			form(side(sign, [[74,11], [83,24], [80,31], [72,29], [74,11]]), '#93dbea', 1.2);
		}
	}
	const nose = face([[14,79], [21,59], [48,48], [83,52], [119,57], [166,50], [199,49], [222,63], [225,83], [214,100], [178,105], [122,109], [66,106], [27,100], [14,79]]);
	if(open) for (const x of [37, 180]) form([[x,91],[x+12,123],[x+24,90]],white);
	form(nose, green, 2.4);
	shade(face([[17,83], [49,98], [132,103], [210,91], [210,102], [133,108], [37,103], [17,83]]));
	for (const sign of [-1,1]) {
		const x = 120 + sign*53;
		form(ellipse(x, y+71, 13, 9), '#78bb63', 1.3);
		form(ellipse(x-sign, y+73, 7, 5), ink, 0);
		form(ellipse(120 + sign*84,y+84,11,5), '#f6a584', 0);
		for(const [dx,dy] of [[59,84],[70,87],[64,92]] as const) form(ellipse(120+sign*dx, y+dy, 1.6, 1.5), ink, 0);
		mark(side(sign, [[9,72], [20,68], [29,70]]), 1.3);
		mark(side(sign, [[24,84], [32,80], [41,83]]), 1.1);
	}
	if (sore) {
		for (const sign of [-1,1]) {
			for (let i=0;i<3;i++) mark(side(sign,[[95,103+i*5],[116-i*3,99+i*12]]),2.6,'#e56b40');
			mark(side(sign,[[9,-16],[18,-31]]),3.1,'#e56b40');
		}
		mark(face([[120,-22],[120,-39]]),3.1,'#e56b40');
	}
}
for (const [index,pose] of (['waiting','ouch','grin'] as const).entries()) {
	s.wash += `<g transform="translate(${240*index} 0)">`;
	head(pose);
	s.wash += '</g>';
}
write('api-form-play-1-croc', svg(s,'0 0 720 210'));
s.wash = '';
s.hatch = '';
tooth(18,2,34,40);
write('api-form-play-1-tooth',svg(s,'0 0 36 46'));
s.wash = '';
glint(13,16,14);
glint(26,6,5);
write('api-form-play-1-glint',svg(s,'0 0 34 33'));
