import { page, ellipse, curve, ink, cream, type P } from './home-play-pen.ts';
import { arc } from './kit.ts';

const teal = '#70c4bb';
const mint = '#aae5cb';
const coral = '#fa8990';
const gold = '#ffdc76';

function letter() {
	const { line, shape, oval, shade, save } = page(65137);
	shape([[3,5],[46,4],[135,3],[156,24],[158,146],[2,147]], cream, 1.9);
	shape([[135,4],[156,24],[135,24]], '#dbcba7', 1.3);
	shade([[135,24],[156,24],[155,29]], 2.1);
	for (const [y, widths] of [[52,[18,27,36,31]],[60,[36,32,14,35]],[68,[28,38,21]],[80,[25,30,36,15]],[88,[37,28]]] as const) {
		let x = 14;
		for(const length of widths){
			line([[x,y],[x+length*.6,y-.6],[x+length,y]],1.7,'#84796a');
			x += length + 5;
		}
	}
	line(curve([[16,104],[29,94],[22,105],[38,97],[34,102],[49,98],[56,100],[71,97]]),1.4);
	oval(122,94,22,20,'#ffd4ce',1.2);
	line(arc(122,94,19,17,10,350,32),1.3,'#ca4745');
	const red = '#d94343';
	for (const d of [-1,1]) line([[122-9*d,86],[122+9*d,101]],4.1,red);
	line([[30,2],[29,18],[22,21],[19,16],[19,3]],2,ink);
	save('letter',160,150);
}

function machine(){
	const { line, box, shape, oval, shade, save, s } = page(1488);
	s.hatch += ellipse(150,258,123,6,32).map(([x,y])=>`M${Math.round(x)} ${Math.round(y)}l-4 4`).join('');
	shade([[39,250],[267,250],[282,262],[23,262]],2,-.75,'#937d6c');
	const shelf='#305053';
	for (const x of [47,223]) box(x,242,x+29,258,5,ink);
	box(35,144,265,251,11,'#528e88',2.3);
	box(42,149,258,246,8,'#87cebc',1.2);
	box(57,160,243,237,7,shelf,1.8);
	shade([[61,165],[240,165],[240,233],[61,233]],4,-.91,'#151d30');
	shade([[38,230],[52,241],[247,241],[263,237],[261,249],[43,249]]);
	shape([[17,125],[40,96],[258,96],[283,125],[273,161],[30,162]],mint,2.1);
	box(54,104,246,117,5,ink,1);
	line([[31,117],[46,101],[117,101]],2.5,cream);
	box(17,122,283,188,14,teal,2.35);
	box(19,122,281,179,12,mint,1.2);
	shade([[20,160],[25,173],[45,177],[274,176],[267,183],[29,185]],2);
	box(53,171,247,184,5,ink);
	for(let x=61;x<=234;x+=13){
		shape([[x,172],[x+11,172],[x+6,180]],cream,.65);
	}
	for(const d of [-1,1]){
		const x=150+d*86;
		oval(x,147,16,16,'#67b8a6',1.3);
		oval(x,146,14,14,cream,1.75);
		oval(x-d*4,150,6,8,ink,0);
		oval(x-d*4+2,147,2,2.4,cream,0);
		line([[x-d*16,138],[x+d*11,128]],3.6);
		for(let a=0;a<3;a++) line([[x+d*13+a*4,162],[x+d*13-3+a*4,166]],2.4,coral);
		for(const y of [133,166,228]){
			const xx=150+d*(y===228?101:121);
			oval(xx,y,3.2,3,'#e3eee4',.84);
			line([[xx-1.5,y+1.8],[xx+1.5,y-1.8]],.95);
		}
	}
	box(99,128,201,167,10,ink,1.2);
	box(102,128,198,163,8,coral,1.5);
	line([[107,136],[110,132],[131,132]],1.6,'#ffcbb6');
	shade([[186,130],[196,134],[196,158],[183,161]],3.5);
	for(const y of [207,212,217]) {
		line([[45,y],[52,y]],1.3);
		line([[248,y],[255,y]],1.3);
	}
	for(const x of [64,236]) oval(x,243,2.5,2.3,gold,.9);
	save('shredder',300,270);
}

function scraps(){
	const {line, shape, shade, save}=page(16517);
	for(let i=0;i<13;i++){
		const x=10+12*i;
		const end=56-(i*27%13);
		const offset=6*Math.sin(i*1.81);
		const edge=(diff:number):P[]=>curve([[x+diff,1],[x+diff,20],[x+diff+offset*.6,36],[x+diff+offset,end-3],[x+diff+offset*1.7,end]]);
		const band=[...edge(0),...edge(11).reverse()];
		shape(band,i===9?'#ffb6b6':cream,1.02);
		for(const y of [9,17,25,33]) {
			const left=x+offset*y*y/2100;
			if ((i+y)%3!==0) line([[left+1,y],[left+9,y-1]],1.5,i>=9?'#c74641':'#867865');
		}
		if(i%2)shade([[x,1],[x+11,1],[x+11,24],[x,15]],2);
	}
	save('scraps',176,60);
}

letter();
machine();
scraps();
