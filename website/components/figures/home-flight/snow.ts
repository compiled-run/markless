import { landscape, mountain, glint, edge, haze, windowLight, cream, orange, dark, ink, cinnamon } from './landscape.ts';

export function snow(){
	const {far,near,floor,top,base,finish}=landscape(370,'#e1f4ef');
	for(const x of [86,274,445,562]){
		mountain(far,x,132+x%61,136,'#7898ad','#f9f8e7');
	}
	for(let i=0;i<70;i++){
		const x=i*103%600,y=14+i*27%208;
		if(i%10)far.dot(x,y,1.5,cream);
		else glint(far,x,y,6);
	}
	for(let x=9;x<620;x+=31){
		const y=198+x*17%51;
		near.line([[x,y+30],[x,290]],7,edge);
		for(let i=2;i>=0;i--){
			const h=y+i*17,w=17+i*3;
			near.shape([[x,h],[x+w,h+33],[x,h+37],[x-w,h+33]],'#366569',1.2,ink);
			near.shape([[x,h-1],[x+w-3,h+23],[x+5,h+20],[x-5,h+26],[x-w+3,h+23]],'#f4f5e8',1);
		}
	}
	for(const x of [91,392,465]){
		const y=x===465?253:245;
		near.box(x-33,y,66,51,2,'#a65637');
		for(let i=1;i<6;i++)near.line([[x-32,y+i*7],[x+33,y+i*7]],1,ink);
		for(const u of [-16,17]){
			near.box(x+u-9,y+13,18,21,1,windowLight);
			near.line([[x+u,y+13],[x+u,y+34]],1.2);
			near.line([[x+u-9,y+22],[x+u+9,y+22]],1.2);
		}
		near.box(x+13,y-29,10,26,1,cinnamon);
		near.shape([[x-46,y+4],[x,y-27],[x+47,y+4],[x+39,y+9],[x-38,y+9]],'#fffbe8',2);
		near.shade([[x-41,y+3],[x+42,y+1],[x+40,y+8],[x-34,y+8]],edge,3);
	}
	for(let x=0;x<640;x+=56)floor.oval(x,296+x%6,44,14,'#e2f7f4',0);
	for (const [x,y] of [[-27,35],[-12,4],[10,15],[27,27]] as const){
		top.shape([[x-15,191],[x-11,y+59],[x-8,y+30],[x,y],[x+10,y+50],[x+13,191]],'#a4dce4',1.9);
		top.shape([[x-9,y+38],[x,y],[x-2,y+39],[x-7,y+66]],'#f0fffc',0);
		top.line([[x+3,y+32],[x+7,y+63]],1.6,'#5494af');
	}
	top.box(-42,76,84,126,10,haze,2);
	for(let x=-30;x<=30;x+=18) top.oval(x,78,14,10,cream,1.2);
	for(let i=0;i<3;i++)base.oval(0,86+50*i,36,32,'#fff9e9',2.2);
	base.oval(0,43,28,26,'#fff9ed',2);
	base.shade([[24,36],[26,49],[16,62],[0,64]],dark,2.5);
	base.box(-27,3,54,24,9,'#b7403d',2);
	base.dot(0,4,7,cream);
	base.box(-30,17,60,12,4,orange);
	for(let x=-24;x<27;x+=7)base.line([[x,19],[x+1,25]],1.1,cream);
	for(const x of [-11,10])base.dot(x,38,3.1,dark);
	base.shape([[1,40],[-22,46],[2,46]],orange,1.5);
	for(const a of [-12,-6,0,6,12])base.dot(a,56-a*a/32,1.5,dark);
	base.box(-28,59,56,13,4,'#bc433d',2);
	base.box(8,65,13,30,3,orange);
	for (const y of [80,95,110,141,157])base.dot(0,y,3,dark);
	return finish();
}
