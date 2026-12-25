export default(r,p,q)=>{const d=document;
((function(e,t,n,r,i,a,o,s){let c=e.defaultView;if(!c)return;let l=e;if(l.__marklessFragmentTables)return l.__marklessFragmentTables();let u=new WeakSet,d={},f=!0;l.__marklessFragmentTables=()=>void(f=!0);let p=()=>{if(!f)return d;f=!1;for(let t of e.querySelectorAll(`script[${n}]`)){if(u.has(t))continue;u.add(t);let[e,n]=JSON.parse(t.textContent);for(let t in n)d[t]=n[t].map(t=>e[t])}return d},m=new Proxy(d,{get:(e,t)=>p()[t],has:(e,t)=>t in p(),ownKeys:()=>Reflect.ownKeys(p()),getOwnPropertyDescriptor:(e,t)=>Reflect.getOwnPropertyDescriptor(p(),t)}),h=new Promise(t=>{let n=()=>{let n=[...e.head.querySelectorAll(`link[rel="modulepreload"]`)].filter(e=>!c.performance.getEntriesByName(e.href,`resource`).length),r=n.length;if(!r)return t();let i=()=>void(--r||t());for(let e of n)e.addEventListener(`load`,i,{once:!0}),e.addEventListener(`error`,i,{once:!0})};e.readyState===`complete`?n():c.addEventListener(`load`,n,{once:!0})}),g=c.navigator.connection,_;l.__marklessFragmentIdle=h.then(()=>{let e=a();if(!e)return!1;let t=0,n=[];for(let e of[...c.performance.getEntriesByType(`navigation`),...c.performance.getEntriesByType(`resource`)])e.transferSize>0&&(t+=e.transferSize,n.push([e.responseStart,e.responseEnd]));let r=0,i=-1/0;for(let[e,t]of n.sort((e,t)=>e[0]-t[0]))r+=Math.max(0,t-Math.max(e,i)),i=Math.max(i,t);return _=t&&(r===0||t/r*1e3>=e.idleBytesPerSecond)?!0:t>=e.idleMeasuredBytes?!1:g?.effectiveType===`4g`&&g.saveData!==!0});let v=new Set,y=new Map,b=0,x=e=>{s?.(b,e),b=e},S,C,w=t=>{let n=new URL(typeof t==`string`?t:t.href,e.baseURI).href;if(y.has(n))return;let r=e.createElement(`link`);typeof t!=`string`&&`as`in t?(r.rel=`preload`,r.as=t.as):(r.rel=`modulepreload`,r.crossOrigin=`anonymous`),r.href=n,y.set(n,new Promise(e=>r.onload=r.onerror=e)),e.head.appendChild(r)},T=e=>{let t=e.composedPath()[0]??e.target;return(t.nodeType===1?t:t.parentElement)?.closest(`a[href]`)},E=t=>{if(t.hasAttribute(`download`)||t.relList.contains(`external`)||t.target&&t.target!==`_self`)return;let n=new URL(t.href,e.baseURI);return n.origin===c.location.origin?n:void 0},D=e=>e.pathname+e.search===c.location.pathname+c.location.search,O=(t,n=!1)=>{let r=a();if(!r||b&1||t.getAttribute(r.prefetchAttribute)===`none`||!r.intent||!n&&(g?.saveData||e.visibilityState===`hidden`||r.intent<2&&(_===!1||g&&g.effectiveType!==`4g`)))return;let i=E(t),o=i&&m[i.pathname];if(!o||D(i))return;let s=new URL(i.href);s.hash=``,s.pathname=r.requestPrefix+s.pathname;let l=new AbortController,u=c.fetch(s.href,{credentials:`same-origin`,headers:{purpose:`prefetch`},signal:l.signal});u.catch(()=>{});for(let e of[...r.code,...o])w(e);C={url:i.href,at:c.performance.now(),controller:l,response:u},x(b|1)},k=t=>(S||=(x(b|2),i().then(t=>{let n=t(e,m,r,v,y,C);return C=void 0,x(4),n})),S.then(e=>e.replay(t),()=>{b&2&&(C?.controller.abort(),S=C=void 0,x(0))}),S),A=0;c.addEventListener(`pagehide`,()=>c.clearTimeout(A));let j=e=>{c.clearTimeout(A),A=c.setTimeout(e,o)},M=new URL(c.location.href),N=0,P=``,F=n=>{let r=n.composedPath()[0]??n.target;if(n.type===`pointermove`){let e=n;if(c.clearTimeout(N),P===(P=`${e.clientX},${e.clientY}`))return;let t=b<4&&e.pointerType===`mouse`&&T(n),r=t&&a()?.hoverDwellMs;r&&(N=c.setTimeout(()=>b<4&&O(t),r))}else if(n.type===`scroll`)r!==e&&v.add(r);else if(n.type===`popstate`)c.clearTimeout(A),k().then(e=>e.traverse(n),()=>D(M)||j(()=>c.location.reload()));else if(b<4){let r=T(n);if(!r)return;n.type===`click`?r.hasAttribute(t())?I(n):e.addEventListener(`click`,e=>e===n&&I(e),{once:!0}):(n.type!==`pointerover`&&O(r,n.type===`pointerdown`&&n.pointerType!==`touch`),k(n))}};for(let e of[`pointermove`,`scroll`,`pointerover`,`pointerdown`,`touchstart`,`focusin`,`popstate`])c.addEventListener(e,F,{capture:!0,passive:!0});c.addEventListener(`click`,F,!0);let I=e=>{let t=e;if(b===4||t.defaultPrevented||t.button!==0||t.metaKey||t.altKey||t.ctrlKey||t.shiftKey)return;let n=T(e),r=E(n);if(!r||r.hash.startsWith(`#/`)||r.href.includes(`#`)&&D(r)||(e.preventDefault(),D(r)&&!(b&2)))return;let i=c.performance.now();c.clearTimeout(A),k().then(e=>e.go(n,i)||c.location.assign(r.href),()=>j(()=>c.location.assign(r.href)))};e.querySelector(`script[${n}]`)&&h.then(()=>c.requestIdleCallback?c.requestIdleCallback(()=>k(),{timeout:3e3}):c.setTimeout(()=>k(),500))}))(d,()=>"data-markless-router-link","data-markless-router-links",(href)=>import(href),()=>import("/examples/two-apps-snap/_markless/links/12eq9oa.js").then((m)=>m.default),()=>({"code":["/examples/two-apps-snap/build/chunk-49flvmQb.js","/examples/two-apps-snap/build/chunk-gpnvBPdW.js","/examples/two-apps-snap/build/chunk-N6WS92gR.js"],"intent":2,"hoverDwellMs":20,"requestPrefix":"/_markless/fragment","prefetchAttribute":"data-markless-router-prefetch","idleBytesPerSecond":250000,"idleMeasuredBytes":65536}),250);
if(d.__marklessRouterLinkResumerStarted&&d.__marklessRouterHashClickStarted)return;d.__marklessRouterLinkResumerStarted=true;
	const linkAttr = "data-markless-router-link";
	const replaceAttr = "data-markless-router-replace";
	const scrollAttr = "data-markless-router-scroll";
if(location.hash&&location.hash.startsWith('#/'))import("/examples/two-apps-snap/build/chunk-IyF9EPNF.js").catch(()=>{});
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
			const mod = await import("/examples/two-apps-snap/build/chunk-IyF9EPNF.js");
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