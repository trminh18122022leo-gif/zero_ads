/* StreamQuiet 6.0 — Apple Fluid Motion Engine (Glassy Sidebar V10 × Dashboard V18).
   Bounded damped spring physics, interruptible & reversible. Zero external dependencies. */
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
    const finish=()=>{cancelAnimationFrame(raf);raf=0;last=0;state.x=target;state.v=0;paint(target,0);const f=done;done=null;f?.();};
    const tick=t=>{raf=0;if(doc.hidden||media.matches){finish();return;}step(state,target,last?(t-last)/1000:1/60,k,damping);last=t;paint(state.x,state.v);if(state.x===target&&state.v===0){finish();return;}raf=requestAnimationFrame(tick);};
    return {to(value,callback){target=value;done=callback;if(media.matches||doc.hidden){finish();return;}if(!raf){last=0;raf=requestAnimationFrame(tick);}},jump(value){done=null;target=value;finish();},finish,get value(){return state.x;},get velocity(){return state.v;}};
  }

  function makeBridgeSvg(cls,d){
    const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class',cls);
    svg.setAttribute('viewBox','0 0 18 18');
    svg.setAttribute('aria-hidden','true');
    const path=doc.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',d);
    svg.appendChild(path);
    return svg;
  }

  // Continuous Liquid Active Indicator with velocity-coupled elastic stretch & concave metaball bridges.
  function attachRail(nav,selector){
    if(!nav||nav.dataset.fluidRail)return;
    nav.dataset.fluidRail='1';
    let marker,previousY,first=true;
    let curX=0,curW=0,curH=0;
    const paint=(y,vel=0)=>{
      if(!marker)return;
      const stretch=media.matches?0:Math.min(.22,Math.abs(vel)*.00018);
      const sx=1-stretch*.34, sy=1+stretch;
      marker.style.transform=`translate3d(${curX}px,${y}px,0) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    };
    const position=spring(0,paint,{k:390,damping:29});
    const sync=()=>{
      const button=nav.querySelector(selector);
      if(!button){if(marker)marker.hidden=true;return;}
      if(!marker){
        marker=doc.createElement('span');
        marker.className='sq-fluid-marker';
        marker.setAttribute('aria-hidden','true');
        // Concave liquid fillets that fuse the white active capsule seamlessly into the right utility rail
        marker.append(
          makeBridgeSvg('sq-liquid-bridge sq-liquid-bridge-top','M18 0 L18 18 L0 18 A18 18 0 0 0 18 0 Z'),
          makeBridgeSvg('sq-liquid-bridge sq-liquid-bridge-bottom','M0 0 L18 0 L18 18 A18 18 0 0 0 0 0 Z')
        );
        nav.prepend(marker);
      }
      const rect=button.getBoundingClientRect(), nr=nav.getBoundingClientRect();
      const y=button.offsetTop, x=button.offsetLeft, w=button.offsetWidth, h=button.offsetHeight;
      if(rect.width===0||rect.height===0||nr.width===0){marker.hidden=true;return;}
      marker.hidden=false;
      curX=x; curW=w; curH=h;
      marker.style.left='0px';
      marker.style.width=`${w}px`;
      marker.style.height=`${h}px`;
      if(!nav.classList.contains('sq-fluid-ready'))nav.classList.add('sq-fluid-ready');
      if(first||media.matches){position.jump(y);first=false;}
      else if(previousY!==y){position.to(y);}
      else{paint(position.value,position.velocity);}
      previousY=y;
    };
    const observer=new MutationObserver(sync);
    observer.observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-selected','aria-current','class']});
    if(typeof ResizeObserver==='function'){
      const ro=new ResizeObserver(sync);
      ro.observe(nav);
      if(nav.parentElement)ro.observe(nav.parentElement);
    }
    root.addEventListener('resize',sync,{passive:true});
    media.addEventListener('change',sync);
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)position.finish();});
    sync();
    return {sync};
  }

  // Stable hit target + spring depth + subtle magnetic pull + floating Apple Liquid Glass tooltip.
  function attachDepth(nav){
    if(!nav||nav.dataset.depthRail)return;
    nav.dataset.depthRail='1';
    const states=new Map();
    let tip=null,tipTarget=null,tipTimer=0;
    function ensureTip(){
      if(tip?.isConnected)return tip;
      tip=doc.createElement('div');
      tip.className='sq-glass-tooltip';
      tip.setAttribute('role','tooltip');
      tip.setAttribute('aria-hidden','true');
      doc.body.appendChild(tip);
      return tip;
    }
    function hideTip(){
      clearTimeout(tipTimer);tipTarget=null;
      if(tip){tip.classList.remove('visible');tip.setAttribute('aria-hidden','true');}
    }
    function showTip(b){
      if(doc.body.classList.contains('collapsed')&&nav.id==='nav')return hideTip();
      const label=b.dataset.tooltip||b.getAttribute('aria-label')||b.getAttribute('title');
      if(!label)return hideTip();
      if(b.hasAttribute('title')&&!b.dataset.tooltip){b.dataset.tooltip=b.getAttribute('title');b.removeAttribute('title');}
      tipTarget=b;
      clearTimeout(tipTimer);
      tipTimer=setTimeout(()=>{
        if(tipTarget!==b||!b.isConnected)return;
        const t=ensureTip(), r=b.getBoundingClientRect();
        t.textContent=label;
        t.style.left=`${Math.round(r.right+12)}px`;
        t.style.top=`${Math.round(r.top+r.height/2)}px`;
        t.setAttribute('aria-hidden','false');
        t.classList.add('visible');
      },85);
    }
    function state(b){
      if(states.has(b))return states.get(b);
      const d={hover:false,pressed:false};
      d.motion=spring(0,v=>{b.style.setProperty('--sq-depth',String(Math.max(-1,Math.min(1.2,v))));},{k:480,damping:32});
      states.set(b,d);
      return d;
    }
    function update(b,d){d.motion.to(d.pressed?-.85:d.hover?1:0);}
    function button(e){const b=e.target.closest?.('button');return b&&nav.contains(b)&&!b.disabled?b:null;}
    function glint(b,e){
      const r=b.getBoundingClientRect();
      if(!r.width||!r.height)return;
      const rx=(e.clientX-r.left)/r.width, ry=(e.clientY-r.top)/r.height;
      b.style.setProperty('--sq-glint-x',`${Math.max(0,Math.min(100,rx*100))}%`);
      b.style.setProperty('--sq-glint-y',`${Math.max(0,Math.min(100,ry*100))}%`);
      // Subtle magnetic pull (max +/- 2.4px) that springs back cleanly on pointer leave
      b.style.setProperty('--sq-mag-x',`${((rx-.5)*4.8).toFixed(2)}px`);
      b.style.setProperty('--sq-mag-y',`${((ry-.5)*4.8).toFixed(2)}px`);
    }
    nav.addEventListener('pointerover',e=>{const b=button(e);if(!b||b.contains(e.relatedTarget)||e.pointerType==='touch')return;showTip(b);if(media.matches)return;const d=state(b);d.hover=true;glint(b,e);update(b,d);});
    nav.addEventListener('pointermove',e=>{const b=button(e);if(b&&!media.matches&&e.pointerType!=='touch')glint(b,e);},{passive:true});
    nav.addEventListener('pointerout',e=>{const b=button(e);if(!b||b.contains(e.relatedTarget))return;if(tipTarget===b)hideTip();const d=state(b);d.hover=false;d.pressed=false;b.style.setProperty('--sq-mag-x','0px');b.style.setProperty('--sq-mag-y','0px');update(b,d);});
    nav.addEventListener('pointerdown',e=>{const b=button(e);if(!b||e.button!==0)return;hideTip();if(media.matches)return;const d=state(b);d.pressed=true;update(b,d);});
    const release=()=>{for(const [b,d] of states)if(d.pressed){d.pressed=false;update(b,d);}};
    root.addEventListener('pointerup',release,{passive:true});root.addEventListener('pointercancel',release,{passive:true});
    const reset=()=>{hideTip();for(const [b,d] of states){d.hover=false;d.pressed=false;d.motion.jump(0);b.style.removeProperty('--sq-glint-x');b.style.removeProperty('--sq-glint-y');b.style.removeProperty('--sq-mag-x');b.style.removeProperty('--sq-mag-y');}};
    root.addEventListener('blur',reset);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset();});media.addEventListener('change',reset);
  }

  // Dynamic Cursor Spotlight on Bento cards, tiles, and glass sections (zero rAF loop).
  function attachSpotlight(container){
    if(!container||container.dataset.sqSpotlight)return;
    container.dataset.sqSpotlight='1';
    const sel='.panel:not(.date-panel),.tile,.metric,.quick-link,.section,.hero';
    let lastCard=null;
    container.addEventListener('pointermove',e=>{
      if(media.matches||e.pointerType==='touch')return;
      const card=e.target.closest?.(sel);
      if(lastCard&&lastCard!==card){lastCard.style.removeProperty('--sq-spot-o');lastCard=null;}
      if(!card||!container.contains(card))return;
      const r=card.getBoundingClientRect();
      if(!r.width||!r.height)return;
      card.style.setProperty('--sq-spot-x',`${Math.round(e.clientX-r.left)}px`);
      card.style.setProperty('--sq-spot-y',`${Math.round(e.clientY-r.top)}px`);
      card.style.setProperty('--sq-spot-o','1');
      lastCard=card;
    },{passive:true});
    container.addEventListener('pointerleave',()=>{if(lastCard){lastCard.style.removeProperty('--sq-spot-o');lastCard=null;}},{passive:true});
  }

  // Dashboard V18 animated count-up counters (tabular-nums, smooth quintic ease-out, bounded).
  function animateCounters(rootEl){
    if(!rootEl)return;
    const nodes=[...rootEl.querySelectorAll('[data-sq-count]')];
    if(!nodes.length)return;
    nodes.forEach((el,idx)=>{
      const target=Number(el.dataset.sqCount);
      const suffix=el.dataset.sqSuffix||'';
      if(!Number.isFinite(target))return;
      if(media.matches||doc.hidden||target===0){el.textContent=String(target)+suffix;return;}
      const delay=idx*75, duration=Math.min(900,Math.max(460,420+Math.log10(Math.max(10,Math.abs(target)))*190));
      const startAt=performance.now()+delay;
      el.textContent='0'+suffix;
      const tick=now=>{
        if(!el.isConnected||doc.hidden||media.matches){el.textContent=String(target)+suffix;return;}
        const p=Math.min(1,Math.max(0,(now-startAt)/duration));
        if(p<=0){requestAnimationFrame(tick);return;}
        const eased=1-Math.pow(1-p,4);
        el.textContent=String(Math.round(target*eased))+suffix;
        if(p<1)requestAnimationFrame(tick);
        else el.textContent=String(target)+suffix;
      };
      requestAnimationFrame(tick);
    });
  }

  // Staggered chart bar and progress bar reveals.
  function animateBars(rootEl){
    if(!rootEl)return;
    const bars=[...rootEl.querySelectorAll('.sq-bar-fill,.sq-progress-fill')];
    if(!bars.length)return;
    if(media.matches){bars.forEach(b=>b.classList.add('sq-bar-ready'));return;}
    requestAnimationFrame(()=>{
      requestAnimationFrame(()=>{
        bars.forEach((b,i)=>{
          b.style.transitionDelay=`${Math.min(360,120+i*55)}ms`;
          b.classList.add('sq-bar-ready');
        });
      });
    });
  }

  // Interruptible outgoing -> incoming page transition (Dashboard V18 0:02-0:05.8).
  let pageSeq=0, exitTimer=0;
  function transitionPage(screenEl,swapFn,onEntered){
    const seq=++pageSeq;
    clearTimeout(exitTimer);
    if(!screenEl||media.matches||doc.hidden||!screenEl.childElementCount){
      screenEl?.classList.remove('page-exit','page-enter');
      swapFn();
      onEntered?.();
      return;
    }
    screenEl.classList.remove('page-enter');
    screenEl.classList.add('page-exit');
    exitTimer=setTimeout(()=>{
      if(seq!==pageSeq)return;
      screenEl.classList.remove('page-exit');
      swapFn();
      void screenEl.offsetWidth;
      screenEl.classList.add('page-enter');
      onEntered?.();
    },115);
  }

  let lastTrigger=null;doc.addEventListener('click',e=>{const el=e.target.closest?.('button,a,summary');if(el&&!el.closest('dialog'))lastTrigger=el;},{capture:true});
  const dialogs=new WeakMap();
  function dialogState(el){if(dialogs.has(el))return dialogs.get(el);const data={dx:0,dy:0,origin:'50% 50%',closing:false};data.motion=spring(0,v=>{const p=Math.max(0,Math.min(1,v));el.style.transformOrigin=data.origin;el.style.transform=`translate3d(${data.dx*(1-v)}px,${data.dy*(1-v)}px,0) scale(${.955+.045*v})`;el.style.opacity=String(p);},{k:370,damping:30});el.addEventListener('cancel',e=>{e.preventDefault();closeDialog(el);});el.addEventListener('close',()=>{if(el.open)return;data.closing=false;data.motion.jump(1);el.style.removeProperty('transform');el.style.removeProperty('opacity');});dialogs.set(el,data);return data;}
  function openDialog(el){const d=dialogState(el);if(el.open){d.closing=false;d.motion.to(1);return;}const trigger=lastTrigger?.isConnected?lastTrigger:doc.activeElement;el.showModal();const r=el.getBoundingClientRect(),a=trigger?.getBoundingClientRect?.();if(a&&r.width&&r.height){const cx=a.left+a.width/2,cy=a.top+a.height/2;d.dx=Math.max(-28,Math.min(28,(cx-r.left-r.width/2)*.14));d.dy=Math.max(-28,Math.min(28,(cy-r.top-r.height/2)*.14));d.origin=`${Math.max(0,Math.min(100,(cx-r.left)/r.width*100))}% ${Math.max(0,Math.min(100,(cy-r.top)/r.height*100))}%`;}else{d.dx=0;d.dy=10;d.origin='50% 50%';}d.closing=false;d.motion.jump(media.matches?1:0);d.motion.to(1);}
  function closeDialog(el){if(!el.open)return;const d=dialogState(el);if(d.closing)return;d.closing=true;d.motion.to(0,()=>{if(d.closing&&el.open)el.close();});}
  // Desktop wheel: rubber-band micro-displacement at real scroll edges. Never consumes scroll or touches playback.
  function bindOverscroll(main){if(!main)return;const motion=spring(0,v=>{if(v===0)main.style.removeProperty('--sq-edge-offset');else main.style.setProperty('--sq-edge-offset',`0 ${Math.max(-10,Math.min(10,v))}px`);},{k:390,damping:35});let timer;
    main.addEventListener('wheel',e=>{if(media.matches||doc.hidden||e.ctrlKey||doc.body.dataset.page==='watch'||doc.querySelector('dialog[open]')||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      let scroll=main;for(let node=e.target;node&&node!==main;node=node.parentElement){if(node.scrollHeight>node.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(node).overflowY))return;}
      if(main.scrollHeight<=main.clientHeight+2||!/(auto|scroll)/.test(getComputedStyle(main).overflowY))scroll=doc.scrollingElement;
      if(!scroll||scroll.scrollHeight<=scroll.clientHeight+2)return;const edge=e.deltaY<0&&scroll.scrollTop<=1||e.deltaY>0&&scroll.scrollTop+scroll.clientHeight>=scroll.scrollHeight-1;
      if(!edge){clearTimeout(timer);motion.to(0);return;}const delta=e.deltaMode===1?e.deltaY*16:e.deltaMode===2?e.deltaY*100:e.deltaY;motion.to(Math.max(-10,Math.min(10,-delta*.07)));clearTimeout(timer);timer=setTimeout(()=>motion.to(0),65);
    },{passive:true});media.addEventListener('change',()=>{if(media.matches){clearTimeout(timer);motion.jump(0);}});doc.addEventListener('visibilitychange',()=>{if(doc.hidden){clearTimeout(timer);motion.jump(0);}});
  }
  root.SQFluid={attachRail,attachDepth,attachSpotlight,animateCounters,animateBars,transitionPage,openDialog,closeDialog,bindOverscroll};
})(typeof window==='undefined'?null:window);
