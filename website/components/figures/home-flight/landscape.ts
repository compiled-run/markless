import { pen, sprite } from '../home-devices-round/pen.ts';
import type { P } from '../ink/ink.ts';

export const ink='#39272a', cream='#fff1d1', honey='#ffc754', orange='#e97345', cinnamon='#9c4930', dark='#43313a', teal='#3c7874';
export const haze='var(--horizon)', roof='var(--roof)', windowLight='var(--lit)', wall='var(--wall)', edge='var(--line)';
export type Pen=ReturnType<typeof pen>;

export function landscape(seed:number, ground:string) {
	const far=pen(seed),near=pen(seed+1),floor=pen(seed+2),top=pen(seed+3),base=pen(seed+4);
	floor.box(-2,288,604,19,0,ground,1.9,ink);
	function finish() {
		return sprite({far:far.finish(),near:near.finish(),floor:floor.finish(),top:top.finish(),base:base.finish()});
	}
	return {far,near,floor,top,base,finish};
}

export function arc(x:number,y:number,rx:number,ry:number,from:number,to:number,n=16):P[]{
	return Array.from({length:n+1},(_,i)=>{
		const a=(from+(to-from)*i/n)*Math.PI/180;
		return [x+Math.cos(a)*rx,y+Math.sin(a)*ry];
	});
}

export function glint(p:Pen,x:number,y:number,r:number,fill=cream) {
	p.shape([[x,y-r],[x+1.5,y-2],[x+r*.72,y],[x+1.5,y+2],[x,y+r],[x-1.5,y+2],[x-r*.72,y],[x-1.5,y-2]],fill,0);
}

export function mountain(p:Pen,x:number,y:number,w:number,fill:string,snow:string) {
	p.shape([[x-w,284],[x-w*.33,y+32],[x-w*.1,y],[x+w*.05,y-1],[x+w*.41,y+44],[x+w,284]],fill,0);
	p.shape([[x-w*.33,y+32],[x-w*.1,y],[x+w*.05,y-1],[x+w*.34,y+34],[x+w*.09,y+24],[x,y+33],[x-7,y+20],[x-w*.17,y+31],[x-w*.23,y+25]],snow,0);
}

export function rope(p:Pen,y:number) {
	p.box(-5,y,10,210,2,'#95593e',1.6);
	for(let i=y;i<201;i+=9)p.line([[-5,i+6],[4,i]],1.3,cream);
}

export function brass(p:Pen,y:number,w=70){
	p.box(-w/2,y,w,13,4,'#d99550',2);
	p.line([[-w/2+4,y+3],[w/2-5,y+3]],2.2,cream);
	p.shade([[3,y+12],[w/2-4,y+6],[w/2-2,y+12]],ink,3);
}
