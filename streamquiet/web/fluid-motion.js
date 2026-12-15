/* StreamQuiet P5: bounded damped spring. No dependency, no perpetual loop. */
(function(root){'use strict';
  function step(state,target,dt,k=340,damping=34){
    dt=Math.min(.05,Math.max(0,dt));
    const n=Math.max(1,Math.ceil(dt/.008)), h=dt/n;
    for(let i=0;i<n;i++){state.v+=(k*(target-state.x)-damping*state.v)*h;state.x+=state.v*h;}
    if(Math.abs(target-state.x)<.002&&Math.abs(state.v)<.025){state.x=target;state.v=0;}
    return state;
  }
  if(typeof module==='object'&&module.exports)module.exports={step};
  if(!root?.document)return;
  const doc=root.document, media=root.matchMedia('(prefers-reduced-motion: reduce)');
  function spring(initial,paint,{k=360,damping=32}={}){
    const state={x:initial,v:0};let target=initial,raf=0,last=0,done;
    const finish=()=>{cancelAnimationFrame(raf);raf=0;last=0;state.x=target;state.v=0;paint(target);const f=done;done=null;f?.();};
    const tick=t=>{raf=0;if(doc.hidden||media.matches){finish();return;}step(state,target,last?(t-last)/1000:1/60,k,damping);last=t;paint(state.x);if(state.x===target&&state.v===0){finish();return;}raf=requestAnimationFrame(tick);};
    return {to(value,callback){target=value;done=callback;if(media.matches||doc.hidden){finish();return;}if(!raf){last=0;raf=requestAnimationFrame(tick);}},jump(value){done=null;target=value;finish();},finish,get value(){return state.x;}};
  }
  function attachRail(nav,selector){if(!nav||nav.dataset.fluidRail)return;nav.dataset.fluidRail='1';let marker,previous,first=true;
    const position=spring(0,y=>{if(marker)marker.style.transform=`translate3d(0,${y}px,0)`;},{k:420,damping:31});
    const sync=()=>{const button=nav.querySelector(selector);if(!button){if(marker)marker.hidden=true;return;}if(!marker){marker=doc.createElement('span');marker.className='sq-fluid-marker';marker.setAttribute('aria-hidden','true');nav.prepend(marker);}
      const rect=button.getBoundingClientRect(),nr=nav.getBoundingClientRect();const y=button.offsetTop, x=button.offsetLeft;
      if(rect.width===0||rect.height===0||nr.width===0){marker.hidden=true;return;}marker.hidden=false;marker.style.left=`${x}px`;marker.style.width=`${button.offsetWidth}px`;marker.style.height=`${button.offsetHeight}px`;
      if(!nav.classList.contains('sq-fluid-ready'))nav.classList.add('sq-fluid-ready');if(first||media.matches){position.jump(y);first=false;}else if(previous!==y)position.to(y);previous=y;
    };
    // Observe selection, not style changes produced by our own renderer.
    const observer=new MutationObserver(sync);observer.observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-selected','aria-current','class']});
    if(typeof ResizeObserver==='function')new ResizeObserver(sync).observe(nav);root.addEventListener('resize',sync,{passive:true});media.addEventListener('change',sync);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)position.finish();});sync();
  }
  // A stable hit target, one bounded spring per touched icon. Moving the icon never moves its hit box.
  function attachDepth(nav){if(!nav||nav.dataset.depthRail)return;nav.dataset.depthRail='1';const states=new Map();
    function state(b){if(states.has(b))return states.get(b);const d={hover:false,pressed:false};d.motion=spring(0,v=>{b.style.setProperty('--sq-depth',String(Math.max(-1,Math.min(1.2,v))));},{k:480,damping:34});states.set(b,d);return d;}
    function update(b,d){d.motion.to(d.pressed?-.8:d.hover?1:0);}
    function button(e){const b=e.target.closest?.('button');return b&&nav.contains(b)&&!b.disabled?b:null;}
    function glint(b,e){const r=b.getBoundingClientRect();if(r.width&&r.height){b.style.setProperty('--sq-glint-x',`${Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100))}%`);b.style.setProperty('--sq-glint-y',`${Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100))}%`);}}
    nav.addEventListener('pointerover',e=>{const b=button(e);if(!b||b.contains(e.relatedTarget)||e.pointerType==='touch'||media.matches)return;const d=state(b);d.hover=true;glint(b,e);update(b,d);});
    nav.addEventListener('pointermove',e=>{const b=button(e);if(b&&!media.matches&&e.pointerType!=='touch')glint(b,e);},{passive:true});
    nav.addEventListener('pointerout',e=>{const b=button(e);if(!b||b.contains(e.relatedTarget))return;const d=state(b);d.hover=false;d.pressed=false;update(b,d);});
    nav.addEventListener('pointerdown',e=>{const b=button(e);if(!b||media.matches||e.button!==0)return;const d=state(b);d.pressed=true;update(b,d);});
    const release=()=>{for(const [b,d] of states)if(d.pressed){d.pressed=false;update(b,d);}};
    root.addEventListener('pointerup',release,{passive:true});root.addEventListener('pointercancel',release,{passive:true});
    const reset=()=>{for(const [b,d] of states){d.hover=false;d.pressed=false;d.motion.jump(0);b.style.removeProperty('--sq-glint-x');b.style.removeProperty('--sq-glint-y');}};
    root.addEventListener('blur',reset);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset();});media.addEventListener('change',reset);
  }
  let lastTrigger=null;doc.addEventListener('click',e=>{const el=e.target.closest?.('button,a,summary');if(el&&!el.closest('dialog'))lastTrigger=el;},{capture:true});
  const dialogs=new WeakMap();
  function dialogState(el){if(dialogs.has(el))return dialogs.get(el);const data={dx:0,dy:0,origin:'50% 50%',closing:false};data.motion=spring(0,v=>{const p=Math.max(0,Math.min(1,v));el.style.transformOrigin=data.origin;el.style.transform=`translate3d(${data.dx*(1-v)}px,${data.dy*(1-v)}px,0) scale(${.965+.035*v})`;el.style.opacity=String(p);});el.addEventListener('cancel',e=>{e.preventDefault();closeDialog(el);});el.addEventListener('close',()=>{if(el.open)return;data.closing=false;data.motion.jump(1);el.style.removeProperty('transform');el.style.removeProperty('opacity');});dialogs.set(el,data);return data;}
  function openDialog(el){const d=dialogState(el);if(el.open){d.closing=false;d.motion.to(1);return;}const trigger=lastTrigger?.isConnected?lastTrigger:doc.activeElement;el.showModal();const r=el.getBoundingClientRect(),a=trigger?.getBoundingClientRect?.();if(a&&r.width&&r.height){const cx=a.left+a.width/2,cy=a.top+a.height/2;d.dx=Math.max(-24,Math.min(24,(cx-r.left-r.width/2)*.12));d.dy=Math.max(-24,Math.min(24,(cy-r.top-r.height/2)*.12));d.origin=`${Math.max(0,Math.min(100,(cx-r.left)/r.width*100))}% ${Math.max(0,Math.min(100,(cy-r.top)/r.height*100))}%`;}else{d.dx=0;d.dy=8;d.origin='50% 50%';}d.closing=false;d.motion.jump(media.matches?1:0);d.motion.to(1);}
  function closeDialog(el){if(!el.open)return;const d=dialogState(el);if(d.closing)return;d.closing=true;d.motion.to(0,()=>{if(d.closing&&el.open)el.close();});}
  // Desktop wheel: only a tiny visual displacement at a real scroll edge. Never consumes scroll or touches playback.
  function bindOverscroll(main){if(!main)return;const motion=spring(0,v=>{if(v===0)main.style.removeProperty('--sq-edge-offset');else main.style.setProperty('--sq-edge-offset',`0 ${Math.max(-10,Math.min(10,v))}px`);},{k:390,damping:35});let timer;
    main.addEventListener('wheel',e=>{if(media.matches||doc.hidden||e.ctrlKey||doc.body.dataset.page==='watch'||doc.querySelector('dialog[open]')||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      let scroll=main;for(let node=e.target;node&&node!==main;node=node.parentElement){if(node.scrollHeight>node.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(node).overflowY))return;}
      if(main.scrollHeight<=main.clientHeight+2||!/(auto|scroll)/.test(getComputedStyle(main).overflowY))scroll=doc.scrollingElement;
      if(!scroll||scroll.scrollHeight<=scroll.clientHeight+2)return;const edge=e.deltaY<0&&scroll.scrollTop<=1||e.deltaY>0&&scroll.scrollTop+scroll.clientHeight>=scroll.scrollHeight-1;
      if(!edge){clearTimeout(timer);motion.to(0);return;}const delta=e.deltaMode===1?e.deltaY*16:e.deltaMode===2?e.deltaY*100:e.deltaY;motion.to(Math.max(-10,Math.min(10,-delta*.07)));clearTimeout(timer);timer=setTimeout(()=>motion.to(0),65);
    },{passive:true});media.addEventListener('change',()=>{if(media.matches){clearTimeout(timer);motion.jump(0);}});doc.addEventListener('visibilitychange',()=>{if(doc.hidden){clearTimeout(timer);motion.jump(0);}});
  }
  root.SQFluid={attachRail,attachDepth,openDialog,closeDialog,bindOverscroll};
})(typeof window==='undefined'?null:window);
