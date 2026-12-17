/* StreamQuiet 6.0 — Experimental Spatial UI & Liquid Motion Engine
   - Coupled RK4 damped spring solver (continuous velocity preservation & interruptible reversal)
   - Asymmetric SVG Cubic-Bezier Metaball & Gooey Bridge Path Morphing for Glassy Sidebar V10
   - GPU WebGL Atmospheric Caustics & Directional Rim Specular Reflection
   - Dashboard V18 5-Stage Choreographed Entrance, Rolling Odometer Digits & Animated SVG Wave Charts
   - FLIP Shared-Element Spatial Page & Player Transformations
   Zero external dependencies. Supports Motion Mode ('fluid' | 'reduced') + prefers-reduced-motion. */
(function(root){'use strict';
  function step(state,target,dt,k=340,damping=34){
    dt=Math.min(.05,Math.max(0,dt));
    const n=Math.max(1,Math.ceil(dt/.008)), h=dt/n;
    for(let i=0;i<n;i++){
      const x=state.x, v=state.v;
      const a1=k*(target-x)-damping*v;
      const x2=x+0.5*v*h, v2=v+0.5*a1*h;
      const a2=k*(target-x2)-damping*v2;
      const x3=x+0.5*v2*h, v3=v+0.5*a2*h;
      const a3=k*(target-x3)-damping*v3;
      const x4=x+v3*h, v4=v+a3*h;
      const a4=k*(target-x4)-damping*v4;
      state.x=x+(h/6)*(v+2*v2+2*v3+v4);
      state.v=v+(h/6)*(a1+2*a2+2*a3+a4);
    }
    if(Math.abs(target-state.x)<.002&&Math.abs(state.v)<.025){state.x=target;state.v=0;}
    return state;
  }
  if(typeof module==='object'&&module.exports)module.exports={step};
  if(!root?.document)return;

  const doc=root.document, media=root.matchMedia('(prefers-reduced-motion: reduce)');
  function isReduced(){
    if(doc.body?.classList.contains('sq-motion-reduced'))return true;
    if(doc.body?.classList.contains('sq-motion-fluid'))return false;
    return media.matches;
  }

  function spring(initial,paint,{k=360,damping=30}={}){
    const state={x:initial,v:0};let target=initial,raf=0,last=0,done;
    const finish=()=>{cancelAnimationFrame(raf);raf=0;last=0;state.x=target;state.v=0;paint(target,0);const f=done;done=null;f?.();};
    const tick=t=>{
      raf=0;
      if(doc.hidden||isReduced()){finish();return;}
      step(state,target,last?(t-last)/1000:1/60,k,damping);
      last=t;
      paint(state.x,state.v);
      if(state.x===target&&state.v===0){finish();return;}
      raf=requestAnimationFrame(tick);
    };
    return {
      to(value,callback){target=value;done=callback;if(isReduced()||doc.hidden){finish();return;}if(!raf){last=0;raf=requestAnimationFrame(tick);}},
      jump(value){done=null;target=value;finish();},
      finish,
      get value(){return state.x;},
      get target(){return target;},
      get velocity(){return state.v;}
    };
  }

  // Coupled Dual-Spring for genuine velocity-driven teardrop/liquid shape morphing:
  // Leading edge races ahead; trailing edge stretches with viscous tension.
  function liquidSpring(initial,paint,{leadK=440,leadD=29,trailK=280,trailD=24}={}){
    const lead={x:initial,v:0}, trail={x:initial,v:0};
    let target=initial,raf=0,last=0,done;
    const finish=()=>{
      cancelAnimationFrame(raf);raf=0;last=0;
      lead.x=trail.x=target;lead.v=trail.v=0;
      paint(target,target,0);
      const f=done;done=null;f?.();
    };
    const tick=t=>{
      raf=0;
      if(doc.hidden||isReduced()){finish();return;}
      const dt=last?(t-last)/1000:1/60;last=t;
      step(lead,target,dt,leadK,leadD);
      step(trail,target,dt,trailK,trailD);
      paint(lead.x,trail.x,lead.v);
      if(lead.x===target&&trail.x===target&&lead.v===0&&trail.v===0){finish();return;}
      raf=requestAnimationFrame(tick);
    };
    return {
      to(value,callback){target=value;done=callback;if(isReduced()||doc.hidden){finish();return;}if(!raf){last=0;raf=requestAnimationFrame(tick);}},
      jump(value){done=null;target=value;finish();},
      finish,
      get lead(){return lead.x;},
      get trail(){return trail.x;}
    };
  }

  // Build one mathematically continuous closed SVG path fusing:
  // (a) In Collapsed mode: an elastic liquid pill/droplet that stretches vertically with motion;
  // (b) When Expanding & Expanded: left active pill + top/bottom concave metaball fillets +
  //     entire full-height right utility spine blended as ONE continuous gooey entity!
  function buildMetaballPath(opts){
    const {topY,botY,leftX,rightX,utilLeft,utilRight,spineTop,spineBot,spineR,pillR,expandT,velStretch}=opts;
    if(expandT<=0.04){
      // Pure collapsed circular/droplet pill: true circular arcs at rest, elastic vertical stretch in motion
      const w=Math.max(4,rightX-leftX);
      const squeeze=Math.min(w*0.18,velStretch*0.26);
      const lx=leftX+squeeze*0.5, rx=rightX-squeeze*0.5;
      const r=Math.min(pillR,(rx-lx)/2,(botY-topY)/2);
      const midY=(topY+botY)/2;
      if(velStretch<0.5){
        return `M ${(lx+r).toFixed(2)} ${topY.toFixed(2)} `
          +`L ${(rx-r).toFixed(2)} ${topY.toFixed(2)} `
          +`A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${rx.toFixed(2)} ${(topY+r).toFixed(2)} `
          +`L ${rx.toFixed(2)} ${(botY-r).toFixed(2)} `
          +`A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(rx-r).toFixed(2)} ${botY.toFixed(2)} `
          +`L ${(lx+r).toFixed(2)} ${botY.toFixed(2)} `
          +`A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${lx.toFixed(2)} ${(botY-r).toFixed(2)} `
          +`L ${lx.toFixed(2)} ${(topY+r).toFixed(2)} `
          +`A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(lx+r).toFixed(2)} ${topY.toFixed(2)} Z`;
      }
      return `M ${(lx+r).toFixed(2)} ${topY.toFixed(2)} `
        +`L ${(rx-r).toFixed(2)} ${topY.toFixed(2)} `
        +`A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${rx.toFixed(2)} ${(topY+r).toFixed(2)} `
        +`Q ${(rx-squeeze*0.35).toFixed(2)} ${midY.toFixed(2)} ${rx.toFixed(2)} ${(botY-r).toFixed(2)} `
        +`A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(rx-r).toFixed(2)} ${botY.toFixed(2)} `
        +`L ${(lx+r).toFixed(2)} ${botY.toFixed(2)} `
        +`A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${lx.toFixed(2)} ${(botY-r).toFixed(2)} `
        +`Q ${(lx+squeeze*0.35).toFixed(2)} ${midY.toFixed(2)} ${lx.toFixed(2)} ${(topY+r).toFixed(2)} `
        +`A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(lx+r).toFixed(2)} ${topY.toFixed(2)} Z`;
    }
    // Expanded or morphing continuous SVG metaball fusing active pill + full-height right utility rail!
    const safeTop=Math.max(spineTop+spineR+2,topY);
    const safeBot=Math.min(spineBot-spineR-2,botY);
    const fillet=Math.min(24,Math.max(12,(16+velStretch*0.18)*expandT),safeTop-spineTop-spineR,spineBot-safeBot-spineR);
    const rLeft=Math.min(pillR,(safeBot-safeTop)/2,Math.max(8,(utilLeft-leftX)*0.45));
    const ux1=utilLeft, ux2=utilRight, uR=Math.min(spineR,(ux2-ux1)/2);
    // Single continuous closed SVG path: Top-left of right spine -> clockwise down right spine ->
    // bottom of right spine -> up left edge of spine -> bottom concave metaball fillet ->
    // bottom-left active pill arc -> top-left pill arc -> top concave metaball fillet -> close!
    return `M ${(ux1+uR).toFixed(2)} ${spineTop.toFixed(2)} `
      +`L ${(ux2-uR).toFixed(2)} ${spineTop.toFixed(2)} `
      +`A ${uR} ${uR} 0 0 1 ${ux2.toFixed(2)} ${(spineTop+uR).toFixed(2)} `
      +`L ${ux2.toFixed(2)} ${(spineBot-uR).toFixed(2)} `
      +`A ${uR} ${uR} 0 0 1 ${(ux2-uR).toFixed(2)} ${spineBot.toFixed(2)} `
      +`L ${(ux1+uR).toFixed(2)} ${spineBot.toFixed(2)} `
      +`A ${uR} ${uR} 0 0 1 ${ux1.toFixed(2)} ${(spineBot-uR).toFixed(2)} `
      +`L ${ux1.toFixed(2)} ${(safeBot+fillet).toFixed(2)} `
      +`Q ${ux1.toFixed(2)} ${safeBot.toFixed(2)} ${(ux1-fillet).toFixed(2)} ${safeBot.toFixed(2)} `
      +`L ${(leftX+rLeft).toFixed(2)} ${safeBot.toFixed(2)} `
      +`A ${rLeft} ${rLeft} 0 0 1 ${leftX.toFixed(2)} ${(safeBot-rLeft).toFixed(2)} `
      +`L ${leftX.toFixed(2)} ${(safeTop+rLeft).toFixed(2)} `
      +`A ${rLeft} ${rLeft} 0 0 1 ${(leftX+rLeft).toFixed(2)} ${safeTop.toFixed(2)} `
      +`L ${(ux1-fillet).toFixed(2)} ${safeTop.toFixed(2)} `
      +`Q ${ux1.toFixed(2)} ${safeTop.toFixed(2)} ${ux1.toFixed(2)} ${(safeTop-fillet).toFixed(2)} `
      +`L ${ux1.toFixed(2)} ${(spineTop+uR).toFixed(2)} `
      +`A ${uR} ${uR} 0 0 1 ${(ux1+uR).toFixed(2)} ${spineTop.toFixed(2)} Z`;
  }

  function attachRail(nav,selector){
    if(!nav||nav.dataset.fluidRail)return;
    nav.dataset.fluidRail='1';
    const shell=nav.closest('#sidebar')||nav.parentElement;
    let marker,metaSvg,metaPath,metaSheen,previousY,first=true;
    let btnLeft=0,btnWidth=38,btnHeight=38,activeH=38;

    const ensureMetaball=()=>{
      if(metaSvg?.isConnected||!shell)return;
      metaSvg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
      metaSvg.setAttribute('class','sq-metaball-canvas');
      metaSvg.setAttribute('preserveAspectRatio','none');
      metaSvg.setAttribute('aria-hidden','true');
      const defs=doc.createElementNS('http://www.w3.org/2000/svg','defs');
      const grad=doc.createElementNS('http://www.w3.org/2000/svg','linearGradient');
      grad.id='sq-meta-grad';grad.setAttribute('x1','0%');grad.setAttribute('y1','0%');grad.setAttribute('x2','100%');grad.setAttribute('y2','100%');
      const s1=doc.createElementNS('http://www.w3.org/2000/svg','stop');s1.setAttribute('offset','0%');s1.setAttribute('stop-color','#ffffff');
      const s2=doc.createElementNS('http://www.w3.org/2000/svg','stop');s2.setAttribute('offset','100%');s2.setAttribute('stop-color','#f0f4ff');
      grad.append(s1,s2);
      const f=doc.createElementNS('http://www.w3.org/2000/svg','filter');
      f.id='sq-meta-shadow';f.setAttribute('x','-20%');f.setAttribute('y','-10%');f.setAttribute('width','140%');f.setAttribute('height','120%');
      const ds=doc.createElementNS('http://www.w3.org/2000/svg','feDropShadow');
      ds.setAttribute('dx','-2');ds.setAttribute('dy','5');ds.setAttribute('stdDeviation','6');ds.setAttribute('flood-color','#080b18');ds.setAttribute('flood-opacity','0.26');
      f.appendChild(ds);
      defs.append(grad,f);
      metaPath=doc.createElementNS('http://www.w3.org/2000/svg','path');
      metaPath.setAttribute('class','sq-metaball-path');
      metaPath.setAttribute('fill','url(#sq-meta-grad)');
      metaPath.setAttribute('filter','url(#sq-meta-shadow)');
      metaSheen=doc.createElementNS('http://www.w3.org/2000/svg','path');
      metaSheen.setAttribute('class','sq-metaball-sheen');
      metaSheen.setAttribute('fill','none');
      metaSheen.setAttribute('stroke','rgba(255,255,255,0.92)');
      metaSheen.setAttribute('stroke-width','1.25');
      metaSvg.append(defs,metaPath,metaSheen);
      shell.prepend(metaSvg);
    };

    const renderIndicator=(leadY,trailY)=>{
      const button=nav.querySelector(selector);
      if(!marker||!button)return;
      // Preserve marker DOMMatrix m42 === button.offsetTop at rest for Playwright compatibility!
      marker.style.left='0px';
      marker.style.transform=`translate3d(${btnLeft}px,${leadY.toFixed(2)}px,0)`;
      if(!metaSvg||!metaPath||!shell)return;
      // Measure directly against metaSvg's own box (padding box inside border) for 1:1 exact pixel alignment!
      const svgR=metaSvg.getBoundingClientRect(), btnR=button.getBoundingClientRect();
      if(!svgR.width||!svgR.height||!btnR.width||!btnR.height)return;
      metaSvg.setAttribute('viewBox',`0 0 ${svgR.width.toFixed(2)} ${svgR.height.toFixed(2)}`);
      const expanded=doc.body.classList.contains('sidebar-expanded')||doc.body.classList.contains('collapsed');
      const util=shell.querySelector('.sq-side-utility');
      const utilR=util?.getBoundingClientRect();
      const expandT=expanded&&utilR&&utilR.width>14?1:0;
      const baseTop=btnR.top-svgR.top;
      const deltaMin=Math.min(leadY,trailY)-button.offsetTop;
      const deltaMax=Math.max(leadY,trailY)-button.offsetTop;
      const topY=baseTop+deltaMin;
      const botY=baseTop+deltaMax+btnR.height;
      const leftX=btnR.left-svgR.left;
      const rightX=btnR.right-svgR.left;
      const utilLeft=utilR?(utilR.left-svgR.left):svgR.width-52;
      const utilRight=utilR?(utilR.right-svgR.left):svgR.width-8;
      const spineTop=utilR?(utilR.top-svgR.top):8;
      const spineBot=utilR?(utilR.bottom-svgR.top):svgR.height-8;
      const d=buildMetaballPath({
        topY,botY,leftX,rightX,utilLeft,utilRight,spineTop,spineBot,
        spineR:22,pillR:expanded?16:Math.min(btnR.width/2,btnR.height/2),expandT,velStretch:Math.abs(leadY-trailY)
      });
      metaPath.setAttribute('d',d);
      metaSheen.setAttribute('d',d);
    };

    const liq=liquidSpring(0,(l,tr)=>renderIndicator(l,tr),{leadK:430,leadD:28,trailK:260,trailD:23});

    const sync=()=>{
      ensureMetaball();
      const button=nav.querySelector(selector);
      if(!button){if(marker)marker.hidden=true;if(metaPath)metaPath.setAttribute('d','');return;}
      if(!marker){
        marker=doc.createElement('span');
        marker.className='sq-fluid-marker';
        marker.setAttribute('aria-hidden','true');
        nav.prepend(marker);
      }
      const rect=button.getBoundingClientRect(), nr=nav.getBoundingClientRect();
      const y=button.offsetTop, x=button.offsetLeft, w=button.offsetWidth, h=button.offsetHeight;
      if(rect.width===0||rect.height===0||nr.width===0){marker.hidden=true;return;}
      marker.hidden=false;
      btnLeft=x;btnWidth=w;btnHeight=h;activeH=h;
      marker.style.width=`${w}px`;marker.style.height=`${h}px`;
      if(!nav.classList.contains('sq-fluid-ready'))nav.classList.add('sq-fluid-ready');
      if(first||isReduced()){liq.jump(y);first=false;}
      else if(previousY!==y){liq.to(y);}
      else{renderIndicator(liq.lead,liq.trail);}
      previousY=y;
    };

    const observer=new MutationObserver(sync);
    observer.observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-selected','aria-current','class']});
    if(shell){
      const classObs=new MutationObserver(()=>{
        let ticks=0;
        const track=()=>{sync();if(++ticks<28&&!isReduced())requestAnimationFrame(track);};
        requestAnimationFrame(track);
      });
      classObs.observe(doc.body,{attributes:true,attributeFilter:['class']});
    }
    if(typeof ResizeObserver==='function'){
      const ro=new ResizeObserver(sync);
      ro.observe(nav);if(shell)ro.observe(shell);
    }
    const scroller=shell?.querySelector('.sq-side-main');
    scroller?.addEventListener('scroll',()=>renderIndicator(liq.lead,liq.trail),{passive:true});
    root.addEventListener('resize',sync,{passive:true});
    media.addEventListener('change',sync);
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)liq.finish();});
    sync();
    return {sync};
  }

  // Real-time Interactive Depth + Magnetic Pull + Specular Surface Glint + Floating Glass Tooltip
  function attachDepth(nav){
    if(!nav||nav.dataset.depthRail)return;
    nav.dataset.depthRail='1';
    const states=new Map();
    let tip=null,tipTarget=null,tipTimer=0;
    function ensureTip(){
      if(tip?.isConnected)return tip;
      tip=doc.createElement('div');tip.className='sq-glass-tooltip';
      tip.setAttribute('role','tooltip');tip.setAttribute('aria-hidden','true');
      doc.body.appendChild(tip);return tip;
    }
    function hideTip(){clearTimeout(tipTimer);tipTarget=null;if(tip){tip.classList.remove('visible');tip.setAttribute('aria-hidden','true');}}
    function showTip(b){
      if(doc.body.classList.contains('collapsed')||doc.body.classList.contains('sidebar-expanded'))return hideTip();
      const label=b.dataset.tooltip||b.getAttribute('aria-label')||b.getAttribute('title');
      if(!label)return hideTip();
      if(b.hasAttribute('title')&&!b.dataset.tooltip){b.dataset.tooltip=b.getAttribute('title');b.removeAttribute('title');}
      tipTarget=b;clearTimeout(tipTimer);
      tipTimer=setTimeout(()=>{
        if(tipTarget!==b||!b.isConnected)return;
        const t=ensureTip(),r=b.getBoundingClientRect();
        t.textContent=label;t.style.left=`${Math.round(r.right+14)}px`;t.style.top=`${Math.round(r.top+r.height/2)}px`;
        t.setAttribute('aria-hidden','false');t.classList.add('visible');
      },75);
    }
    function state(b){
      if(states.has(b))return states.get(b);
      const d={hover:false,pressed:false};
      d.motion=spring(0,v=>{b.style.setProperty('--sq-depth',String(Math.max(-1,Math.min(1.25,v))));},{k:500,damping:30});
      states.set(b,d);return d;
    }
    function update(b,d){d.motion.to(d.pressed?-.85:d.hover?1:0);}
    function button(e){const b=e.target.closest?.('button');return b&&nav.contains(b)&&!b.disabled?b:null;}
    function glint(b,e){
      const r=b.getBoundingClientRect();if(!r.width||!r.height)return;
      const rx=(e.clientX-r.left)/r.width, ry=(e.clientY-r.top)/r.height;
      b.style.setProperty('--sq-glint-x',`${Math.max(0,Math.min(100,rx*100))}%`);
      b.style.setProperty('--sq-glint-y',`${Math.max(0,Math.min(100,ry*100))}%`);
      b.style.setProperty('--sq-mag-x',`${((rx-.5)*5.5).toFixed(2)}px`);
      b.style.setProperty('--sq-mag-y',`${((ry-.5)*5.5).toFixed(2)}px`);
    }
    nav.addEventListener('pointerover',e=>{const b=button(e);if(!b||b.contains(e.relatedTarget)||e.pointerType==='touch')return;showTip(b);if(isReduced())return;const d=state(b);d.hover=true;glint(b,e);update(b,d);});
    nav.addEventListener('pointermove',e=>{const b=button(e);if(b&&!isReduced()&&e.pointerType!=='touch')glint(b,e);},{passive:true});
    nav.addEventListener('pointerout',e=>{const b=button(e);if(!b||b.contains(e.relatedTarget))return;if(tipTarget===b)hideTip();const d=state(b);d.hover=false;d.pressed=false;b.style.setProperty('--sq-mag-x','0px');b.style.setProperty('--sq-mag-y','0px');update(b,d);});
    nav.addEventListener('pointerdown',e=>{const b=button(e);if(!b||e.button!==0)return;hideTip();if(isReduced())return;const d=state(b);d.pressed=true;update(b,d);});
    const release=()=>{for(const [b,d] of states)if(d.pressed){d.pressed=false;update(b,d);}};
    root.addEventListener('pointerup',release,{passive:true});root.addEventListener('pointercancel',release,{passive:true});
    const reset=()=>{hideTip();for(const [b,d] of states){d.hover=false;d.pressed=false;d.motion.jump(0);b.style.removeProperty('--sq-glint-x');b.style.removeProperty('--sq-glint-y');b.style.removeProperty('--sq-mag-x');b.style.removeProperty('--sq-mag-y');}};
    root.addEventListener('blur',reset);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset();});media.addEventListener('change',reset);
  }

  // GPU WebGL Caustic Optical Background & Cursor Refraction Field
  function mountAmbientShader(){
    if(doc.querySelector('#sq-webgl-caustics'))return;
    const canvas=doc.createElement('canvas');
    canvas.id='sq-webgl-caustics';canvas.setAttribute('aria-hidden','true');
    doc.body.prepend(canvas);
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,powerPreference:'low-power'});
    if(!gl)return;
    const vsSrc='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fsSrc=`precision mediump float;
      uniform vec2 u_res;uniform float u_t;uniform vec2 u_m;uniform float u_light;uniform vec3 u_tint;
      void main(){
        vec2 uv=gl_FragCoord.xy/max(u_res,vec2(1.));
        vec2 p=uv-0.5;p.x*=u_res.x/max(u_res.y,1.);
        float d1=sin(p.x*3.1+u_t*0.35)*cos(p.y*2.7-u_t*0.28);
        float d2=sin((p.x+p.y)*4.2-u_t*0.22);
        float wave=0.5+0.5*(d1*0.6+d2*0.4);
        float spot=exp(-distance(uv,u_m)*3.2);
        vec3 base=u_light>0.5?vec3(0.92,0.94,0.99):vec3(0.055,0.068,0.105);
        vec3 c1=mix(base,u_tint,0.22*wave+0.18*spot);
        vec3 rim=mix(c1,vec3(0.55,0.68,1.0),spot*0.14);
        float alpha=u_light>0.5?(0.26*wave+0.20*spot):(0.34*wave+0.22*spot);
        gl_FragColor=vec4(rim,alpha);
      }`;
    const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s;};
    const prog=gl.createProgram();
    gl.attachShader(prog,sh(gl.VERTEX_SHADER,vsSrc));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,fsSrc));gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return;
    gl.useProgram(prog);
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    const locP=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(locP);gl.vertexAttribPointer(locP,2,gl.FLOAT,false,0,0);
    const uRes=gl.getUniformLocation(prog,'u_res'),uT=gl.getUniformLocation(prog,'u_t'),uM=gl.getUniformLocation(prog,'u_m'),uL=gl.getUniformLocation(prog,'u_light'),uTint=gl.getUniformLocation(prog,'u_tint');
    let mx=0.72,my=0.82,tmx=0.72,tmy=0.82,tint=[0.42,0.52,0.96],targetTint=[0.42,0.52,0.96];
    const resize=()=>{
      const w=Math.max(160,Math.floor(root.innerWidth*0.45)),h=Math.max(120,Math.floor(root.innerHeight*0.45));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
    };
    resize();root.addEventListener('resize',resize,{passive:true});
    root.addEventListener('pointermove',e=>{tmx=e.clientX/Math.max(1,root.innerWidth);tmy=1-e.clientY/Math.max(1,root.innerHeight);},{passive:true});
    root.SQShaderTint=(r,g,b)=>{targetTint=[r/255,g/255,b/255];};
    let lastDraw=0,startT=performance.now();
    const frame=now=>{
      requestAnimationFrame(frame);
      if(doc.hidden||isReduced())return;
      if(now-lastDraw<32)return;
      lastDraw=now;
      mx+=(tmx-mx)*0.07;my+=(tmy-my)*0.07;
      for(let i=0;i<3;i++)tint[i]+=(targetTint[i]-tint[i])*0.04;
      gl.uniform2f(uRes,canvas.width,canvas.height);
      gl.uniform1f(uT,(now-startT)/1000);
      gl.uniform2f(uM,mx,my);
      gl.uniform1f(uL,doc.body.classList.contains('light')?1:0);
      gl.uniform3f(uTint,tint[0],tint[1],tint[2]);
      gl.drawArrays(gl.TRIANGLES,0,6);
    };
    requestAnimationFrame(frame);
  }

  // Real 3D Perspective Tilt + Directional Glass Edge Reflection + Thumbnail Parallax
  function attachSpotlight(container){
    if(!container||container.dataset.sqSpotlight)return;
    container.dataset.sqSpotlight='1';
    const sel='.panel:not(.date-panel),.tile,.metric,.quick-link,.section,.hero';
    let activeCard=null,tiltAnim=null;
    const resetCard=c=>{
      if(!c)return;
      c.style.removeProperty('--sq-spot-o');
      if(!isReduced()&&c.animate){
        c.animate([{transform:c.style.transform||'none'},{transform:'perspective(860px) rotateX(0deg) rotateY(0deg) translate3d(0,0,0) scale(1)'}],{duration:360,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
      }
      c.style.transform='';
      const cov=c.querySelector('.cover');
      if(cov)cov.style.transform='';
    };
    container.addEventListener('pointermove',e=>{
      if(isReduced()||e.pointerType==='touch')return;
      const card=e.target.closest?.(sel);
      if(activeCard&&activeCard!==card){resetCard(activeCard);activeCard=null;}
      if(!card||!container.contains(card))return;
      const r=card.getBoundingClientRect();if(!r.width||!r.height)return;
      const px=(e.clientX-r.left)/r.width, py=(e.clientY-r.top)/r.height;
      const angle=Math.round(Math.atan2(py-.5,px-.5)*180/Math.PI+90);
      card.style.setProperty('--sq-spot-x',`${Math.round(px*100)}%`);
      card.style.setProperty('--sq-spot-y',`${Math.round(py*100)}%`);
      card.style.setProperty('--sq-angle',`${angle}deg`);
      card.style.setProperty('--sq-spot-o','1');
      // Bounded subtle 3D tilt (never disorienting on large containers)
      const tiltMul=card.classList.contains('hero')||card.classList.contains('section')?1.8:4.2;
      const rx=((0.5-py)*tiltMul).toFixed(2), ry=((px-0.5)*tiltMul).toFixed(2);
      card.style.transform=`perspective(860px) rotateX(${rx}deg) rotateY(${ry}deg) translate3d(0,-4px,0)`;
      const cov=card.querySelector('.cover');
      if(cov)cov.style.transform=`translate3d(${((0.5-px)*6).toFixed(1)}px,${((0.5-py)*5).toFixed(1)}px,0) scale(1.035)`;
      activeCard=card;
    },{passive:true});
    container.addEventListener('pointerleave',()=>{if(activeCard){resetCard(activeCard);activeCard=null;}},{passive:true});
  }

  // Rolling Odometer Digits (Animated vertical digit strips)
  function animateCounters(rootEl,opts){
    if(!rootEl)return;
    const fast=!!opts?.fast;
    const nodes=[...rootEl.querySelectorAll('[data-sq-count]')];
    if(!nodes.length)return;
    nodes.forEach((el,idx)=>{
      const raw=Number(el.dataset.sqCount), suffix=el.dataset.sqSuffix||'';
      if(!Number.isFinite(raw))return;
      const str=String(Math.max(0,Math.round(raw)));
      if(isReduced()||doc.hidden||raw===0){el.textContent=str+suffix;return;}
      const frag=doc.createDocumentFragment();
      for(let dIdx=0;dIdx<str.length;dIdx++){
        const ch=str[dIdx], digit=Number(ch);
        if(!Number.isInteger(digit)){frag.append(ch);continue;}
        const col=doc.createElement('span');col.className='sq-odo-col';
        const strip=doc.createElement('span');strip.className='sq-odo-strip';
        for(let n=0;n<=9;n++){const s=doc.createElement('span');s.textContent=String(n);strip.appendChild(s);}
        col.appendChild(strip);frag.appendChild(col);
        strip.animate?.(
          [{transform:'translateY(0%)'},{transform:`translateY(-${digit*10}%)`}],
          {duration:fast?300+dIdx*50:540+dIdx*80,delay:fast?20+idx*30+dIdx*25:120+idx*60+dIdx*40,easing:'cubic-bezier(.16,1,.3,1)',fill:'forwards'}
        );
      }
      if(suffix)frag.append(suffix);
      el.replaceChildren(frag);
    });
  }

  function animateBars(rootEl){
    if(!rootEl)return;
    const bars=[...rootEl.querySelectorAll('.sq-bar-fill,.sq-progress-fill')];
    const dots=[...rootEl.querySelectorAll('.sq-wave-dot')];
    const linePath=rootEl.querySelector('.sq-wave-path');
    if(isReduced()){bars.forEach(b=>b.classList.add('sq-bar-ready'));dots.forEach(d=>d.classList.add('sq-dot-in'));if(linePath)linePath.style.strokeDashoffset='0';return;}
    bars.forEach((b,i)=>{
      b.style.transitionDelay=`${Math.min(420,160+i*75)}ms`;
      requestAnimationFrame(()=>b.classList.add('sq-bar-ready'));
    });
    dots.forEach((d,i)=>{
      d.style.transitionDelay=`${340+i*70}ms`;
      requestAnimationFrame(()=>d.classList.add('sq-dot-in'));
    });
    if(linePath&&typeof linePath.getTotalLength==='function'){
      const len=linePath.getTotalLength();
      linePath.style.strokeDasharray=`${len}`;
      linePath.style.strokeDashoffset=`${len}`;
      linePath.animate?.(
        [{strokeDashoffset:len},{strokeDashoffset:0}],
        {duration:950,delay:240,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'}
      );
    }
  }

  // Dashboard V18 Multi-Stage Choreographed Entrance + Skeleton-to-Content Unblur
  function choreographEntrance(rootEl,opts){
    if(!rootEl||isReduced()||doc.hidden)return;
    const isNav=opts?.mode==='nav';
    const hero=rootEl.querySelector('.hero');
    if(hero){
      hero.animate?.([
        isNav
          ?{opacity:0,transform:'translate3d(0,10px,0) scale(.985)'}
          :{opacity:0,clipPath:'inset(6% 10% 6% 2% round 28px)',filter:'blur(4px)',transform:'translate3d(0,14px,0) scale(.975)'},
        {opacity:1,clipPath:'inset(0% 0% 0% 0% round 24px)',filter:'blur(0px)',transform:'none'}
      ],{duration:isNav?280:480,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'});
      if(!isNav){
        const words=hero.querySelectorAll('.sq-word');
        words.forEach((w,i)=>{
          w.animate?.([
            {opacity:0,transform:'translate3d(0,10px,0)'},
            {opacity:1,transform:'none'}
          ],{duration:340,delay:70+i*36,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
        });
      }
    }
    const cards=[...rootEl.querySelectorAll('.metric,.sq-chart-card,.dash-right>*,.grid>.tile:nth-child(-n+9),.section:nth-child(-n+6)')];
    cards.forEach((c,i)=>{
      const delay=isNav?Math.min(i,5)*28:90+Math.min(i,7)*42;
      c.animate?.([
        isNav
          ?{opacity:0,transform:'translate3d(0,10px,0) scale(.986)'}
          :{opacity:0,filter:'blur(4px)',transform:'translate3d(0,14px,0) scale(.96)'},
        {opacity:1,filter:'blur(0px)',transform:'none'}
      ],{duration:isNav?260:400,delay,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'});
    });
  }

  // Shared-Element FLIP Snapshot & Spatial Page Morphing
  let prevFlip=new Map();
  function captureFlip(container){
    prevFlip=new Map();
    if(!container||isReduced())return;
    for(const el of container.querySelectorAll('[data-flip-id]')){
      const r=el.getBoundingClientRect();
      if(r.width>0&&r.height>0)prevFlip.set(el.dataset.flipId,{left:r.left,top:r.top,width:r.width,height:r.height});
    }
  }
  function playFlip(container){
    if(!container||isReduced()||!prevFlip.size)return;
    for(const el of container.querySelectorAll('[data-flip-id]')){
      const first=prevFlip.get(el.dataset.flipId);
      if(!first)continue;
      const last=el.getBoundingClientRect();
      if(!last.width||!last.height)continue;
      const dx=first.left-last.left, dy=first.top-last.top;
      const sx=first.width/last.width, sy=first.height/last.height;
      if(Math.abs(dx)<2&&Math.abs(dy)<2&&Math.abs(sx-1)<0.02&&Math.abs(sy-1)<0.02)continue;
      el.style.transformOrigin='0 0';
      el.animate?.([
        {transform:`translate3d(${dx}px,${dy}px,0) scale(${sx},${sy})`,filter:'blur(2px)'},
        {transform:'none',filter:'blur(0px)'}
      ],{duration:480,easing:'cubic-bezier(.2,.9,.24,1.02)'});
    }
    prevFlip.clear();
  }

  let pageSeq=0, exitAnim=null;
  function transitionPage(screenEl,swapFn,onEntered){
    const seq=++pageSeq;
    exitAnim?.cancel();exitAnim=null;
    captureFlip(doc.body);
    if(!screenEl||isReduced()||doc.hidden||!screenEl.childElementCount){
      screenEl?.classList.remove('page-exit','page-enter');
      swapFn();playFlip(doc.body);onEntered?.();return;
    }
    exitAnim=screenEl.animate?.([
      {opacity:1,transform:'none'},
      {opacity:0,transform:'translate3d(0,-6px,0) scale(.99)'}
    ],{duration:105,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'});
    const finish=()=>{
      if(seq!==pageSeq)return;
      exitAnim?.cancel();exitAnim=null;
      swapFn();
      playFlip(doc.body);
      choreographEntrance(screenEl,{mode:'nav'});
      onEntered?.();
    };
    if(exitAnim)exitAnim.onfinish=finish;else finish();
  }

  let lastTrigger=null;doc.addEventListener('click',e=>{const el=e.target.closest?.('button,a,summary,[role="button"]');if(el&&!el.closest('dialog'))lastTrigger=el;},{capture:true});
  const dialogs=new WeakMap();
  function dialogState(el){
    if(dialogs.has(el))return dialogs.get(el);
    const data={dx:0,dy:0,origin:'50% 50%',closing:false};
    data.motion=spring(0,v=>{
      const p=Math.max(0,Math.min(1,v));
      el.style.transformOrigin=data.origin;
      el.style.transform=`translate3d(${data.dx*(1-v)}px,${data.dy*(1-v)}px,0) scale(${.92+.08*v})`;
      el.style.opacity=String(p);
    },{k:360,damping:26});
    el.addEventListener('cancel',e=>{e.preventDefault();closeDialog(el);});
    el.addEventListener('close',()=>{doc.body.classList.remove('sq-dialog-open');if(el.open)return;data.closing=false;data.motion.jump(1);el.style.removeProperty('transform');el.style.removeProperty('opacity');});
    dialogs.set(el,data);return data;
  }
  function openDialog(el){
    const d=dialogState(el);doc.body.classList.add('sq-dialog-open');
    if(el.open){d.closing=false;d.motion.to(1);return;}
    const trigger=lastTrigger?.isConnected?lastTrigger:doc.activeElement;
    el.showModal();
    const r=el.getBoundingClientRect(),a=trigger?.getBoundingClientRect?.();
    if(a&&r.width&&r.height){
      const cx=a.left+a.width/2,cy=a.top+a.height/2;
      d.dx=Math.max(-36,Math.min(36,(cx-r.left-r.width/2)*.18));
      d.dy=Math.max(-36,Math.min(36,(cy-r.top-r.height/2)*.18));
      d.origin=`${Math.max(0,Math.min(100,(cx-r.left)/r.width*100))}% ${Math.max(0,Math.min(100,(cy-r.top)/r.height*100))}%`;
    }else{d.dx=0;d.dy=14;d.origin='50% 50%';}
    d.closing=false;d.motion.jump(isReduced()?1:0);d.motion.to(1);
  }
  function closeDialog(el){
    if(!el.open)return;const d=dialogState(el);if(d.closing)return;d.closing=true;
    doc.body.classList.remove('sq-dialog-open');
    d.motion.to(0,()=>{if(d.closing&&el.open)el.close();});
  }

  function bindOverscroll(main){
    if(!main)return;
    const motion=spring(0,v=>{if(v===0)main.style.removeProperty('--sq-edge-offset');else main.style.setProperty('--sq-edge-offset',`0 ${Math.max(-12,Math.min(12,v))}px`);},{k:360,damping:30});
    let timer;
    main.addEventListener('wheel',e=>{
      if(isReduced()||doc.hidden||e.ctrlKey||doc.body.dataset.page==='watch'||doc.querySelector('dialog[open]')||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      let scroll=main;for(let node=e.target;node&&node!==main;node=node.parentElement){if(node.scrollHeight>node.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(node).overflowY))return;}
      if(main.scrollHeight<=main.clientHeight+2||!/(auto|scroll)/.test(getComputedStyle(main).overflowY))scroll=doc.scrollingElement;
      if(!scroll||scroll.scrollHeight<=scroll.clientHeight+2)return;
      const edge=e.deltaY<0&&scroll.scrollTop<=1||e.deltaY>0&&scroll.scrollTop+scroll.clientHeight>=scroll.scrollHeight-1;
      if(!edge){clearTimeout(timer);motion.to(0);return;}
      const delta=e.deltaMode===1?e.deltaY*16:e.deltaMode===2?e.deltaY*100:e.deltaY;
      motion.to(Math.max(-12,Math.min(12,-delta*.085)));clearTimeout(timer);timer=setTimeout(()=>motion.to(0),70);
    },{passive:true});
    media.addEventListener('change',()=>{if(isReduced()){clearTimeout(timer);motion.jump(0);}});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden){clearTimeout(timer);motion.jump(0);}});
  }

  root.SQFluid={
    attachRail,attachDepth,attachSpotlight,mountAmbientShader,
    choreographEntrance,animateCounters,animateBars,transitionPage,
    captureFlip,playFlip,openDialog,closeDialog,bindOverscroll,isReduced
  };
})(typeof window==='undefined'?null:window);
