import { landscape, arc, mountain, rope, cream, orange, honey, ink, dark, haze, edge, windowLight } from './landscape.ts';

export function lantern(){
	const {far,near,top,base,floor,finish}=landscape(200,'#be6044');
	mountain(far,402,119,183,haze,cream);
	for(let x=0;x<600;x+=55) far.oval(x,257,71,41+(x%23),haze,0);
	for(const x of [74,470]){
		const y=x===74?199:179;
		far.line([[x,y+12],[x,y-27]],2,edge);
		for(let i=0;i<4;i++){
			const w=25+i*6, h=y+24*i;
			far.box(x-w+8,h,2*w-16,26,1,'#a74b37',1,edge);
			for(let u=-w+12;u<w-9;u+=9) far.box(x+u,h+3,5,11,0,windowLight,.9,edge);
			far.shape([[x-w-9,h-3],[x-w+3,h-2],[x-9,h-14],[x,h-17],[x+7,h-14],[x+w-2,h-3],[x+w+9,h-5],[x+w,h+3],[x-w,h+3]],dark,1,edge);
			far.line([[x-w,h],[x+w,h]],1.2,honey);
		}
	}
	for(let i=0;i<10;i++){
		const x=i*60+19,y=232+(i*29)%43;
		near.shape([[x-8,294],[x+3,y+20],[x-17,y-2],[x+2,y+6],[x+19,y-18],[x+10,y+18],[x+5,293]],'#6b403d',1.7);
		for(const [dx,dy] of [[-27,4],[24,0],[-1,-10],[3,8]] as const){
			near.oval(x+dx,y+dy,26,18,'#e59691',1.2,edge);
			near.oval(x+dx-3,y+dy-4,22,14,'#ffc3ad',0);
			for(let k=0;k<6;k++)near.dot(x+dx-16+k*6,y+dy-(k*11%15)+3,2.3,k%2?'#f58f88':cream);
		}
	}
	for(let i=0;i<22;i++)far.oval((i*97)%600,135+i*23%105,3,1.8,'#f98983',0);
	for(let x=0;x<600;x+=25)floor.box(x,294,20,13,1,'#854334',1.2);
	floor.line([[0,292],[601,292]],2,cream);
	rope(top,58);
	top.box(-17,0,34,68,3,dark);
	top.oval(0,34,33,30,'#df4935',2.5);
	top.oval(0,34,21,30,'#ff8248',1.4);
	top.oval(0,34,11,29,'#ffc96d',0);
	for(let y=14;y<59;y+=7){
		const w=32*Math.sqrt(1-((y-34)/30)**2);
		top.line([[-w,y],[0,y-2],[w,y]],1.1,'#81362a');
	}
	top.line([[16,49],[21,42],[21,37]],3.4,cream);
	for(let i=-1;i<=1;i++)top.line([[i*4,1],[i*7,-8]],2.4,orange);
	base.box(-25,15,50,206,2,'#be412a',2.5);
	base.box(-19,25,8,182,1,'#fa8f55',0);
	base.box(-30,17,60,14,2,orange);
	base.shape([[-42,0],[-24,4],[21,4],[42,0],[36,16],[24,19],[-28,18],[-39,14]],dark,2);
	base.line([[-36,6],[-18,10],[19,10],[37,6]],2,honey);
	base.oval(0,50,14,14,honey);
	for(let i=0;i<5;i++)base.dot(7*Math.sin(i*1.257),50+7*Math.cos(i*1.257),4.8,orange);
	base.dot(0,50,3,cream);
	base.shade([[10,30],[24,30],[24,165],[15,165]],ink,4);
	base.line(arc(0,51,18,17,5,175),1.4,ink);
	return finish();
}
