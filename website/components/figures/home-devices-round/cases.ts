import { ink, kraft, lid, pen, sheet, sleeve, sprite } from './pen.ts';

export function cases() {
	const b=pen(28);
	b.cast(209,241,180,15);
	b.box(9,11,397,230,12,kraft,1.4);
	b.box(6,7,396,230,11,sheet,1.7);
	b.line([[6,38],[221,38],[401,38]],1.2);
	b.box(79,14,283,17,8,lid,.86);
	for(const x of [23,40,57]) b.oval(x,22,5,5,x===23?sleeve:kraft,1);
	for(const y of [18,23,28]) b.line([[379,y],[391,y]],1);
	const p=pen(43);
	p.cast(207,226,180,17);
	p.box(8,26,406,208,31,kraft,1.25);
	p.cross([[19,199],[414,186],[412,223],[400,233],[24,234]],ink,2);
	p.box(6,21,406,206,30,lid,1.8);
	p.box(12,27,394,194,25,sheet,.95);
	p.box(18,97,10,54,5,ink,0);
	p.dot(23,142,2.1,kraft);
	p.line([[165,214],[253,214]],2.6);
	p.line([[75,18],[119,18]],2.6);
	const m=pen(65);
	m.cast(223,247,123,10);
	m.shape([[162,207],[247,207],[264,240],[277,247],[142,247],[154,239]],kraft,1.2);
	m.cross([[162,207],[247,207],[264,240],[153,240]],ink,2.5);
	m.line([[152,241],[268,241]],1.55);
	m.box(15,3,387,218,13,kraft,1.55);
	m.shade([[300,219],[399,184],[399,213],[390,220]],ink,2);
	m.box(21,12,375,188,9,sheet,.95);
	m.dot(210,8,2);
	return sprite({browser:b.finish(),phone:p.finish(),mac:m.finish()});
}
