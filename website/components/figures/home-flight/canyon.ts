import { landscape, glint, ink, honey, orange, cream, cinnamon, dark, edge, haze } from './landscape.ts';

export function canyon(){
	const {far,near,floor,top,base,finish}=landscape(390,'#cb7646');
	for(const [x,y,w] of [[44,153,58],[185,203,77],[374,163,47],[494,176,98],[581,143,30]] as const){
		far.shape([[x-98,258],[x-34,y+74],[x-24,y+70],[x-15,y+18],[x,y+15],[x+2,y],[x+w,y],[x+w+5,y+49],[x+w+22,y+57],[x+w+46,258]],haze,0);
		far.shade([[x+6,y+8],[x+19,y],[x,y+71],[x-4,y+56]],edge,5,1.8);
		far.line([[x+10,y+20],[x+w-3,y+19]],1.3,edge);
	}
	for(const x of [89,118,159,190,217,238])near.oval(x,179+Math.round(x*.21),20-x/20,12,'#ffe6cb',.85,edge);
	near.box(0,266,600,23,1,'#bb704b');
	for(let x=0;x<600;x+=39)near.line([[x,269],[x+22,290]],4,ink);
	for(let x=54;x<=420;x+=91){
		for(const u of [16,62]) {
			near.dot(x+u,257,10,dark);
			near.dot(x+u,257,6,honey);
		}
		near.box(x,243,92,10,2,ink);
		if(x<400){
			near.box(x,216,83,35,3,'#b1432f',1.7);
			near.box(x-3,211,89,9,3,dark);
			for(let n=0;n<4;n++)near.box(x+6+n*19,224,13,15,1,'#ffcf78',1.3);
		}else{
			near.box(x+23,220,70,28,5,'#45787a',2);
			near.box(x,204,36,45,2,cinnamon);
			near.box(x-6,199,46,7,2,dark);
			near.box(x+8,211,18,21,2,honey);
			near.shape([[x+57,220],[x+54,200],[x+47,187],[x+81,187],[x+74,202],[x+71,220]],dark);
			near.box(x+48,187,34,6,2,orange);
			near.oval(x+90,233,8,10,honey);
			near.shape([[x+85,245],[x+105,264],[x+82,264]],orange);
		}
	}
	for(let x=0;x<600;x+=38)floor.line([[x,293],[x+10,294]],2.5,cream);
	top.shape([[-41,196],[-39,66],[-33,49],[-34,16],[-29,2],[10,0],[35,7],[38,65],[36,82],[40,110],[42,196]],'#c1643e',2.3);
	for(let y=15;y<180;y+=29){
		top.shape([[-34,y],[8,y+2],[36,y+6],[36,y+16],[-34,y+12]],'#ed9c66',1);
		top.line([[-27,y+5],[-5,y+6]],1.3,cream);
	}
	top.shade([[19,8],[34,15],[36,110],[24,125]],ink,3.3);
	top.line([[-16,1],[-4,12],[-14,24]],2.4);
	const green='#71a368';
	base.box(-21,1,42,200,20,green,2.3);
	for (const [x,y] of [[-33,19],[32,38]] as const) {
		const d=Math.sign(x);
		base.line([[d*16,y+40],[x,y+37],[x,y]],19,ink);
		base.line([[d*11,y+40],[x,y+37],[x,y]],14,green);
		base.line([[x-3,y+6],[x-3,y+31]],1.8,honey);
	}
	for(const x of [-13,-4,6,14]){
		base.line([[x,14],[x,162]],1.4,'#345541');
		for(let y=14;y<165;y+=22)base.line([[x-3,y-2],[x,y+2],[x+4,y-3]],1.3,cream);
	}
	for(let i=0;i<6;i++)base.dot(2+9*Math.sin(i*1.047),8+7*Math.cos(i*1.047),5.8,'#ef5948');
	base.dot(2,8,5,honey);glint(base,5,6,3);
	return finish();
}
