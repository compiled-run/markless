import { arc, brass, landscape, cream, orange, honey, ink, dark, edge, windowLight, haze } from './landscape.ts';

export function harbor(){
	const {far,near,top,base,floor,finish}=landscape(451,'#217084');
	far.shape([[0,242],[35,222],[110,216],[130,231],[268,250],[360,250],[445,203],[531,210],[600,242],[600,297],[0,297]],haze,0);
	for(const x of [86,235,430]){
		far.line([[x,180],[x+8,182],[x+14,188],[x+20,182],[x+30,180]],1.7,edge);
	}
	far.shape([[454,222],[465,146],[490,146],[499,222]],cream,2);
	for(const y of [157,187])far.shape([[463,y],[490,y-8],[493,y+5],[460,y+16]],orange,1);
	far.box(460,126,34,19,2,windowLight);
	for(const x of [469,486])far.line([[x,128],[x,145]],1.4);
	far.box(454,144,46,6,1,dark);
	far.shape([[454,127],[477,110],[500,127]],orange);
	far.dot(477,110,3,honey);
	far.box(0,239,600,62,1,'#509aa6',1.2,edge);
	for(const x of [90,231,402,538]) {
		const y=234+(x%25);
		near.line([[x,y-58],[x,y]],2);
		near.shape([[x+4,y-50],[x+32,y-9],[x+4,y-9]],cream,1.3);
		near.shape([[x-4,y-41],[x-4,y-9],[x-23,y-9]],'#ffc98f',1.1);
		near.shape([[x,y-57],[x+19,y-52],[x,y-48]],orange,1);
		near.shape([[x-32,y-4],[x+40,y-4],[x+27,y+9],[x-20,y+10]],'#b74232',1.6);
		near.line([[x-25,y],[x+31,y]],1.3,cream);
	}
	for (let i=0;i<3;i++){
		for(let x=0;x<600;x+=50){
			near.shape([...arc(x+25,276+13*i,27,13,180,360),[x+52,303],[x-2,303]],['#75c6c9','#50a5b1','#358391'][i]!,1.4,cream);
			near.line([[x+12,270+i*14],[x+21,267+i*14],[x+26,267+i*14]],1.3,cream);
		}
	}
	for(let x=0;x<600;x+=42)floor.line([[x,295],[x+19,295]],2,cream);
	for(let y=65;y<=210;y+=18){
		top.oval(0,y,8,14,'#819496',2);
		top.oval(0,y,4,9,dark,1.1);
		top.line([[0,y+6],[0,y+14]],4,'#b8c2c0');
	}
	top.oval(0,57,13,12,honey,2);
	top.oval(0,57,8,7,dark,1);
	top.shape([[-6,11],[-20,15],[-31,28],[-40,20],[-24,8],[-9,2],[0,0],[16,4],[38,19],[30,27],[18,16],[6,12],[6,55],[-6,55]],'#5e747c',2.5);
	top.box(-28,39,56,9,3,'#92abaa',2.3);
	for (const d of [-1,1]) top.shape([[d*41,33],[d*25,20],[d*39,14]],'#92abaa',2);
	top.line([[-3,8],[-3,38]],1.6,cream);
	base.box(-19,52,38,158,3,'#ae6547',2);
	for (const x of [-10,6,11])base.line([[x,70],[x+1,146]],1.5,ink);
	brass(base,59,57);
	base.oval(0,33,32,32,orange,2.4);
	base.oval(0,33,18,18,'#843f2b',2.4);
	base.oval(0,33,14,14,'#c37a55');
	for(let i=0;i<4;i++){
		const a=i*90+30;
		base.shape([...arc(0,33,31,31,a,a+29,6),...arc(0,33,19,19,a+29,a,5)],cream,1.2);
	}
	base.shade(arc(0,33,30,30,13,103),ink,2.8);
	return finish();
}
