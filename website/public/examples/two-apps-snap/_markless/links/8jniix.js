export default(r,p,q)=>{const d=document;
((function(e,t,n,r,i,a,o,s,c,l){let u=e.defaultView;if(!u)return;let d=u.performance,f=e;if(f.__marklessFragmentTables)return f.__marklessFragmentTables();let p=new WeakSet,m={},h=!0;f.__marklessFragmentTables=()=>void(h=!0);let g=()=>{if(!h)return m;h=!1;for(let t of e.querySelectorAll(`script[${r}]`)){if(p.has(t))continue;p.add(t);let[e,n]=JSON.parse(t.textContent);for(let t in n)m[t]=n[t].map(t=>e[t])}return m},_=new Proxy(m,{get:(e,t)=>g()[t],has:(e,t)=>t in g(),ownKeys:()=>Reflect.ownKeys(g()),getOwnPropertyDescriptor:(e,t)=>Reflect.getOwnPropertyDescriptor(g(),t)}),v=new Promise(t=>{let n=()=>{let n=[...e.head.querySelectorAll(`link[rel="modulepreload"]`)].filter(e=>!d.getEntriesByName(e.href,`resource`).length),r=n.length;if(!r)return t();let i=()=>void(--r||t());for(let e of n)e.addEventListener(`load`,i),e.addEventListener(`error`,i)};e.readyState===`complete`?n():u.addEventListener(`load`,n)}),y=u.navigator.connection,b,x=()=>{let e=0,t=[];for(let n of[...d.getEntriesByType(`navigation`),...d.getEntriesByType(`resource`)])n.transferSize>0&&n.responseEnd&&(e+=n.transferSize,t.push([n.responseStart,n.responseEnd]));let n=0,r=0;for(let[e,i]of t.sort((e,t)=>e[0]-t[0]))n+=Math.max(0,i-Math.max(e,r)),r=Math.max(r,i);return{bytes:e,rate:e&&e/n*1e3}};f.__marklessFragmentIdle=v.then(()=>{let e=o();if(!e)return!1;let{bytes:t,rate:n}=x();return b=n>=e.idleBytesPerSecond?!0:t>=e.idleMeasuredBytes?!1:y?.effectiveType===`4g`&&y.saveData!==!0});let S=new Set,C=new Map,w=0,T=e=>{l?.(w,e),w=e},E,D,O=(t,n)=>{let r=new URL(typeof t==`string`?t:t.href,e.baseURI).href;if(C.has(r))return;let i=e.createElement(`link`);typeof t!=`string`&&`as`in t?(i.rel=n?`preload`:`prefetch`,i.as=t.as):(i.rel=`modulepreload`,i.crossOrigin=`anonymous`),i.href=r,i.rel!==`prefetch`&&C.set(r,new Promise(e=>i.onload=i.onerror=e)),e.head.appendChild(i)},k=e=>{let t=e.composedPath()[0]??e.target;return(t.nodeType===1?t:t.parentElement)?.closest(`a[href]`)},A=t=>{if(t.hasAttribute(`download`)||t.relList.contains(`external`)||t.target&&t.target!==`_self`)return;let n=new URL(t.href,e.baseURI);return n.origin===u.location.origin?n:void 0},j=e=>e.pathname+e.search===u.location.pathname+u.location.search,M=(t,n=!1)=>{let r=o();if(!r||w&1||t.getAttribute(r.prefetchAttribute)===`none`||!r.intent||!n&&(y?.saveData||e.visibilityState===`hidden`||r.intent<2&&(b===!1||y&&y.effectiveType!==`4g`)))return;let i=A(t),a=i&&_[i.pathname];if(!a||j(i))return;let s=new URL(i.href);s.hash=``,s.pathname=r.requestPrefix+s.pathname;let c=new AbortController,l=u.fetch(s.href,{credentials:`same-origin`,headers:{purpose:`prefetch`,[r.heldTexts[1]]:[...e.querySelectorAll(`script[${r.heldTexts[0]}]`)].map(e=>e.getAttribute(r.heldTexts[0])).join(` `)},signal:c.signal});l.catch(()=>{});for(let e of[...r.code,...a])(typeof e==`string`||!(`records`in e))&&O(e,n);D={url:i.href,at:d.now(),controller:c,response:l},T(w|1)},N=t=>(E||=(T(w|2),a().then(t=>{let n=t(e,_,i,S,C,D,L,z,B);return D=void 0,T(4),n})),E.then(e=>e.replay(t),()=>{w&2&&(D?.controller.abort(),E=D=void 0,T(0))}),E),P=0;u.addEventListener(`pagehide`,()=>u.clearTimeout(P));let F=e=>{u.clearTimeout(P),P=u.setTimeout(e,s)},[I]=d.getEntriesByType(`navigation`),L=new URL(I&&I.type!==`navigate`?I.name:u.location.href),R,z=(e,t)=>{if(!R){if(!t)return!1;u.history.back()}return R=e,!0},B=(e,t)=>{let n=()=>{u.history.scrollRestoration=`auto`,u.location.assign(e)};z(n,t)||n()},V=()=>{let e=u.history.state;N().then(t=>t.traverse(e),()=>j(L)||F(()=>u.location.reload()))},H=0,U=``,W=n=>{let r=n.composedPath()[0]??n.target;if(n.type===`pointermove`){let e=n;if(u.clearTimeout(H),U===(U=`${e.clientX},${e.clientY}`))return;let t=w<4&&e.pointerType===`mouse`&&k(n),r=t&&o()?.hoverDwellMs;r&&(H=u.setTimeout(()=>w<4&&M(t),r))}else if(n.type===`scroll`)r!==e&&S.add(r);else if(n.type===`popstate`){u.clearTimeout(P);let e=R;if(!e)return V();R=void 0,n.stopImmediatePropagation(),e()}else if(w<4){let r=k(n);if(!r)return;n.type===`click`?r.hasAttribute(t())?K(n):e.addEventListener(`click`,e=>e===n&&K(e),{once:!0}):(n.type!==`pointerover`&&M(r,n.type===`pointerdown`&&n.pointerType!==`touch`),N(n))}};for(let e of[`pointermove`,`scroll`,`pointerover`,`pointerdown`,`touchstart`,`focusin`,`popstate`])u.addEventListener(e,W,{capture:!0,passive:!0});u.addEventListener(`click`,W,!0),j(L)||V();let G,K=e=>{let t=e;if(w===4||t.defaultPrevented||t.button!==0||t.metaKey||t.altKey||t.ctrlKey||t.shiftKey)return;let r=k(e),i=A(r);if(!i||i.hash.startsWith(`#/`)||i.href.includes(`#`)&&j(i))return;e.preventDefault();let a=d.now();u.clearTimeout(P);let o=()=>u.history.state?.__marklessFragment?.waiting,s=!r.hasAttribute(n)&&i.href!==u.location.href;if(G=e,s&&!o()){let e=u.history.state?.__marklessFragment?.id;u.history.scrollRestoration=`manual`,u.history.pushState({__marklessFragment:{id:Math.random().toString(36).slice(2),x:0,y:0,waiting:{from:e,by:d.timeOrigin}}},``)}let c=()=>!s||o()?!1:(u.history.scrollRestoration=`auto`,!0),l=()=>B(i.href,o());N().then(t=>G!==e||c()||t.go(r,a)||l(),()=>c()||F(l))};e.querySelector(`script[${r}]`)&&(x().rate>=c&&a().catch(()=>{}),v.then(()=>u.requestIdleCallback?u.requestIdleCallback(()=>N(),{timeout:3e3}):u.setTimeout(()=>N(),500)))}))(d,()=>"data-markless-router-link","data-markless-router-replace","data-markless-router-links",(href)=>import(href),()=>import("/examples/two-apps-snap/_markless/links/1qjuj2r.js").then((m)=>m.default),()=>({"code":["/examples/two-apps-snap/build/chunk-piohKMpV.js","/examples/two-apps-snap/build/chunk-gpnvBPdW.js","/examples/two-apps-snap/build/chunk-DTuDqeU4.js"],"intent":2,"heldTexts":["data-markless-texts","x-markless-texts"],"hoverDwellMs":20,"requestPrefix":"/_markless/fragment","prefetchAttribute":"data-markless-router-prefetch","idleBytesPerSecond":250000,"idleMeasuredBytes":65536}),250,250000);
if(d.__marklessRouterLinkResumerStarted&&d.__marklessRouterHashClickStarted)return;d.__marklessRouterLinkResumerStarted=true;
	const linkAttr = "data-markless-router-link";
	const replaceAttr = "data-markless-router-replace";
	const scrollAttr = "data-markless-router-scroll";
if(location.hash&&location.hash.startsWith('#/'))import("/examples/two-apps-snap/build/chunk-aFSpFN3n.js").catch(()=>{});
	if (d.__marklessRouterHashClickStarted) return;
	d.__marklessRouterHashClickStarted = true;
	const anchorFrom = (event) => {
		const target = event.composedPath && event.composedPath()[0] || event.target;
		return target && target.closest ? target.closest('a[href]') : target && target.parentElement && target.parentElement.closest ? target.parentElement.closest('a[href]') : null;
	};
	const sameOrigin = (href) => {
		try {
			const url = new URL(href, location.href);
			return url.origin === location.origin ? url : null;
		} catch {
			return null;
		}
	};
	d.addEventListener('click', async (event) => {
		if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
		const anchor = anchorFrom(event);
		if (!anchor || !anchor.hasAttribute(linkAttr) || anchor.hasAttribute('download')) return;
		const target = anchor.getAttribute('target');
		if (target && target !== '_self') return;
		if (anchor.relList && anchor.relList.contains('external')) return;
		const url = sameOrigin(anchor.href);
		if (!url || !url.hash.startsWith('#/')) return;
		event.preventDefault();
		try {
			const mod = await import("/examples/two-apps-snap/build/chunk-aFSpFN3n.js");
			const navigate = mod.navigateMarklessRouterLink;
			if (typeof navigate === 'function') {
				await navigate({
					href: url.href,
					replace: anchor.hasAttribute(replaceAttr),
					scroll: anchor.getAttribute(scrollAttr) === 'manual' ? 'manual' : undefined,
				});
			} else {
				location.assign(url.href);
			}
		} catch (error) {
			setTimeout(() => { throw error; });
			location.assign(url.href);
		}
	}, true);
};