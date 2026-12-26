import { bank, dive, puppy } from './animals.ts';
import { cases } from './cases.ts';
import { frames } from './frames.ts';
import { cream, dark, gold, honey, ink, kraft, lid, pen, sheet, sleeve, sprite } from './pen.ts';

function bell() {
	const p=pen(42);
	p.cast(108,143,89,14);
	p.oval(110,134,78,17,sleeve,1.6);
	p.oval(110,128,78,17,kraft,1.3);
	p.shade([[42,135],[72,142],[178,133],[161,147],[74,150]],ink,1.9);
	const shell=pen(43);
	shell.shape([[43,122],[50,101],[55,79],[68,62],[87,51],[111,47],[139,52],[159,66],[169,90],[173,111],[179,122],[151,131],[78,131]],kraft,1.6);
	shell.cross([[109,128],[142,108],[156,82],[152,64],[166,80],[178,120],[152,130]],dark,2.1);
	shell.line([[65,101],[71,78],[90,63],[105,61]],7,sheet);
	shell.oval(110,122,69,10,'',1.5);
	const cap=pen(44);
	cap.box(104,28,12,22,2,honey,1);
	cap.oval(110,28,21,8,sleeve,1.45);
	const plate=pen(45);
	plate.cast(261,144,62,12);
	plate.oval(260,135,63,15,lid,1.1);
	for(const y of [121,108,95]){
		plate.oval(260,y,51,14,sleeve,1.1);
		plate.oval(260,y-5,51,13,kraft,1.1);
		plate.shade([[267,y+7],[309,y],[293,y+11],[275,y+13]],ink,1.6);
	}
	plate.shape([[219,88],[246,79],[286,83],[299,91],[291,99],[290,119],[283,125],[280,104],[258,105],[249,115],[244,102],[225,99]],honey,1);
	plate.box(244,73,28,15,4,gold,1);
	return sprite({base:p.finish(),shell:shell.finish(),cap:cap.finish(),plate:plate.finish()});
}

function green() {
	const p=pen(144);
	p.oval(180,128,167,30,kraft,1.1);
	p.shade([[27,137],[168,138],[332,132],[294,146],[242,153],[118,152]],ink,3.4);
	p.oval(261,121,14,5,dark,1);
	p.line([[261,121],[261,23]],2.4);
	p.shape([[261,23],[282,18],[315,27],[292,37],[283,44],[261,42]],sleeve,1.4);
	p.line([[263,41],[276,36],[289,36]],1);
	p.box(52,162,251,10,5,lid,1);
	p.box(177,162,58,10,3,gold,1);
	const club=pen(148);
	club.shape([[24,18],[29,16],[61,118],[57,120]],kraft,1.35);
	club.shape([[20,16],[30,12],[41,50],[32,53]],sleeve,1.35);
	club.box(43,106,20,17,3,ink,1);
	club.line([[51,109],[60,109]],1.3,cream);
	const ball=pen(154);
	ball.oval(77,112,10,10,sheet,1.4);
	ball.shade([[68,114],[84,109],[82,119],[76,121]],ink,2);
	return sprite({green:p.finish(),club:club.finish(),ball:ball.finish()});
}

function racer() {
	const p=pen(404);
	p.line([[9,143],[87,144],[345,143]],1.5);
	p.shade([[12,145],[344,145],[296,149],[26,151]],ink,3.2);
	for(let i=0;i<3;i++) for(let j=0;j<4;j++) if((i+j)%2===0)p.box(295+j*11,43+i*11,11,11,0,ink,0);
	p.box(295,43,44,33,0,'',1.2);
	p.line([[295,142],[295,40]],2.1);
	p.dot(295,39,3);
	const body=pen(405);
	body.cast(157,140,80,7);
	body.shape([[76,123],[81,94],[101,91],[124,60],[171,60],[200,92],[235,98],[246,123],[237,130],[81,131]],sleeve,1.55);
	body.shape([[114,92],[131,66],[146,66],[146,92]],sheet,1.2);
	body.shape([[154,66],[168,66],[190,92],[154,92]],sheet,1.2);
	body.shade([[89,124],[209,117],[234,107],[240,126],[111,130]],dark,2.8);
	body.box(151,97,12,4,1,dark,0);
	body.oval(237,107,6,5,gold,1);
	body.oval(161,113,15,14,cream,1);
	const wheel=pen(406);
	wheel.oval(114,126,18,18,ink,1.3);
	wheel.oval(114,126,11,11,kraft,.9);
	wheel.line([[107,125],[123,126]],3.1);
	wheel.line([[114,118],[114,134]],3.1);
	return sprite({road:p.finish(),body:body.finish(),wheel:wheel.finish()});
}

export const toys=()=>({devices:frames(), cases:cases(),'high-dive':dive(),'order-up':bell(),speak:puppy(),putt:green(),clockwork:racer(),savings:bank()});
