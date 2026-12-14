// Hero B. The five leaves pivot at their stems and catch the light in sequence.
(() => {
  const box = document.querySelector('.canopy');
  const get = s => box.querySelector(s);
  const list = s => Array.from(box.querySelectorAll(s));
  const garden = get('.sun-garden');
  const story = document.getElementById('mascot-story');
  const pause = get('.freeze');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const rays = get('.sunlight');
  const beams = get('.beams');
  const sheep = get('.sheep');
  const shadow = get('.ground');
  const eyes = get('.eyes');
  const happy = get('.happy-eyes');
  const smile = get('.smile');
  const laugh = get('.laugh');
  const cheeks = get('.cheeks');
  const joy = get('.joy-marks');
  const feelers = get('.feelers');
  const drifts = list('.drift');
  const stars = list('.sparks use');
  const { PI, sin, cos, min, max, exp } = Math;
  const clamp = n => max(0,min(1,n));
  const ease = n => clamp(n)**2 * (3-2*clamp(n));
  const round = n => n.toFixed(2);
  const move = (x,y) => 'translate('+round(x)+' '+round(y)+')';
  const scale = size => ' scale('+size.toFixed(3)+')';
  const rotate = angle => ' rotate('+round(angle)+')';
  const transform = (node,t) => node.setAttribute('transform',t);
  const opacity = (node,o) => node.setAttribute('opacity',round(clamp(o)));
  function particle(group, color, radius) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',radius ? 'circle' : 'use');
    if (radius) node.setAttribute('r',radius);
    else node.setAttribute('href','#shine');
    node.setAttribute('fill',color);
    group.appendChild(node);
    return node;
  }

  // Pivot, tip and angle are in the original symbol's coordinate system.
  const tips = [[26,161],[190,42],[88,15],[37,56],[13,116]];
  const order = [4,0,1,2,3];
  const foliage = list('.blade').map((blade,i)=>{
    const [x,y] = blade.dataset.base.split(' ').map(Number);
    const gleam = particle(blade,'#fffef2');
    transform(gleam,move(...tips[i])+scale(.72));
    return {blade, x, y, gleam, light:blade.querySelector('.chlorophyll'),
            reach:[.27,.28,.21,.28,.29][i], turn:[-2,6,0,-2,-5][i], delay:order[i]*.16};
  });

  // Pre-sample the two curved arrows so the moving highlights follow the artwork exactly.
  const arcs = list('.arc').map((arc,i)=>{
    const length = arc.getTotalLength();
    const points = Array.from({length:401},(_,k)=>arc.getPointAtLength(length*k/400));
    const trail = Array.from({length:9},(_,k)=>
      particle(get('.tracers'),k===0?'#fff':i===0?'#ffb316':'#82bb33', k ? 6-k*.52 : 4));
    return {points,trail};
  });
  const photons = Array.from({length:24},(_,i)=>
    particle(get('.photons'),['#ffbd18','#fff','#ffce36','#fffcda'][i%4],i%6===0 ? 0 : 1.7+i%3));
  const sparkles = Array.from({length:16},(_,i)=>
    particle(get('.burst'),['#ffbc22','#9bcd43','#ffd838'][i%3], i%3===0 ? 0 : 2.8));

  const duration = 7.2;
  let time = 0, phase = .55, orbit = .32, flash = 10;
  let mx = 0, my = 0, x = 0, y = 0, focus = 0, hovering = false;
  let inView = false, frozen = false, stillGrown = false, request = 0, last = 0;
  function paint(still) {
    const p = still ? (stillGrown ? 3 : 0) : phase;
    const range = (start,rise,end,fall) => ease((p-start)/rise)*(1-ease((p-end)/fall));
    const sun = range(.12,1.05,3.1,1.85);
    const boost = still ? 0 : ease((flash-.36)/.35)*(1-ease((flash-1.45)/.44));
    const lift = max(boost,range(1.42,.76,3.4,1.45));
    const squint = max(ease(boost),range(2.07,.21,3.51,.24));
    const grin = max(ease(boost),range(1.98,.23,3.85,.28));
    const click = still ? 0 : 1-ease(flash/1.65);
    const energy = sun + .25*focus + .55*click;
    const bob = still ? 0 : sin(time*1.84)*4;
    const dy = bob - 7 - lift*9;
    const dx = -5 + x*5;
    const tilt = -1.2 + x*2 - lift*3 + sin(time*1.4)*1.25;

    transform(sheep, move(dx,dy)+move(317,310)+rotate(tilt)+move(-317,-310));
    shadow.setAttribute('rx',round(114+dy*.72));
    opacity(shadow,.8-lift*.3);
    transform(rays,move(18*x,7*y)+move(311,190)+rotate(3.6*x+1.1*sin(time*1.2))+move(-311,-190));
    opacity(beams,.66+.29*energy);
    transform(beams,move(350,140)+' scale('+round(1+.1*energy)+' 1)'+move(-350,-140));

    // A little elastic overshoot on each blade, then a long, soft settling motion.
    for(const leaf of foliage) {
      const {blade,light,gleam,x:cx,y:cy,delay,turn} = leaf;
      const t = p-delay;
      const unfold = max(boost, ease((t-.65)/1.42)*(1-ease((t-4.08)/2.18)));
      const spring = max(0,t-1.65);
      const wave = still ? 0 : .036*sin(spring*9)*exp(-spring*2.3);
      const size = .88+leaf.reach*unfold+wave+.016*focus;
      const angle = turn*(unfold-.5)+1.35*sin(time*2+delay*6)+1.9*x;
      transform(blade,move(cx,cy)+rotate(angle)+scale(size)+move(-cx,-cy));
      const catchLight = ease((t-.2)/.48)*(1-ease((t-1.05)/1.8));
      opacity(light,.06+catchLight*.59+.12*click);
      opacity(gleam,.91*ease((t-.45)/.47)*(1-ease((t-1.34)/.86)));
    }

    // Look toward the light, smile with closed eyes, then look back at the pointer.
    const blink = still ? 0 : 1-ease(Math.abs(p-5.71)/.15);
    transform(eyes,move(3.9*x+1.4*sun,3.3*y-2.6*sun)+move(0,153)+' scale(1 '+round(max(.04,(1-blink)*(1-squint)))+')'+move(0,-153));
    opacity(eyes,1-squint);
    opacity(happy,squint);
    opacity(smile,1-grin);
    transform(laugh,move(173,160)+scale(.32+.68*grin)+move(-173,-160));
    opacity(laugh,grin);
    transform(feelers,move(169,126)+rotate(1.25*sin(time*2.3)+x)+scale(1+.055*lift)+move(-169,-126));
    opacity(cheeks,.68+.32*grin);
    opacity(joy,grin);
    transform(joy,move(480,219)+scale(.72+.28*grin+.045*sin(time*7))+move(-480,-219));

    photons.forEach((node,i)=>{
      const f = (time*(.45+i%5*.027)+i*.618)%1;
      const offset = (i*47%139)-69;
      const px = 510-277*f+offset*(.64+.5*f);
      const py = -48 + 289*f + 9*cos(i*2);
      transform(node,move(px,py)+scale(i%6===0 ? .55+.3*sun : .75+.26*energy));
      opacity(node,ease((f-.14)/.24)*(1-ease((f-.78)/.2))*(.55+.46*energy));
    });
    arcs.forEach(({points,trail},i)=>{
      trail.forEach((node,k)=>{
        const f = ((orbit+2-k*.011)%2)-i;
        const pt = points[Math.round(clamp(f)*400)];
        transform(node,move(pt.x,pt.y));
        opacity(node,ease(f/.074)*(1-ease((f-.926)/.074)));
      });
    });
    stars.forEach((node,i)=>opacity(node,.68+.31*sin(time*2.6+i*2.7)));
    drifts.forEach((leaf,i)=>transform(leaf,move(5*sin(time*1.4+i*1.6),7*cos(time*1.6+i))+rotate(12*sin(time*1.7+i))));
    const pop = still ? 2 : flash<1.25 ? flash/.95 : p>2.08 ? (p-2.08)/1.1 : 2;
    sparkles.forEach((node,i)=>{
      if(pop>=1) {opacity(node,0);return}
      const a = PI*(1.06+i/15*.9);
      const r = (92+89*(1-(1-pop)**2))*(.91+.12*sin(i*13));
      const px=266+r*cos(a), py=208+r*sin(a)+dy;
      transform(node,move(px,py)+scale(1-.35*pop));
      opacity(node,ease(pop*6)*(1-ease((pop-.47)/.52))*ease(py/28));
    });
  }
  function frame(now) {
    if(now-last>=31) {
      const dt = last ? min(.08,(now-last)/1000) : 0;
      last = now;
      const follow = 1-exp(-7.5*dt);
      x += (mx-x)*follow;
      y += (my-y)*follow;
      focus += (Number(hovering)-focus)*follow;
      time += dt;
      flash += dt;
      const step = dt*(1+focus*.14+.6*(1-ease(flash/1.2)));
      phase = (phase+step)%duration;
      orbit = (orbit+2*step/duration)%2;
      paint(false);
    }
    request = requestAnimationFrame(frame);
  }
  function sync() {
    cancelAnimationFrame(request);
    last = 0;
    pause.hidden = motion.matches;
    if (motion.matches) {
      x=y=focus=0;
      paint(true);
    } else if (inView && !document.hidden && !frozen && !story?.open) {
      request = requestAnimationFrame(frame);
    }
  }
  garden.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch' || motion.matches || frozen) return;
    const bounds=garden.getBoundingClientRect();
    // The whole illustration faces left, so screen right is SVG left.
    mx=1-2*clamp((e.clientX-bounds.left)/bounds.width);
    my=2*clamp((e.clientY-bounds.top)/bounds.height)-1;
    hovering=true;
  });
  garden.addEventListener('pointerleave',()=>{mx=my=0; hovering=false});
  garden.addEventListener('click',()=>{
    if(motion.matches || frozen) {
      stillGrown=!stillGrown;
      paint(true);
    } else {
      flash=0;
      // A second tap during a smile feeds the loop without collapsing the leaves.
      if(phase<.8 || phase>6.85) phase=.8;
    }
  });
  pause.addEventListener('click',()=>{
    frozen=!frozen;
    stillGrown=phase>2 && phase<4;
    pause.title=frozen?'Resume animation':'Pause animation';
    pause.setAttribute('aria-label',pause.title);
    pause.querySelector('use').setAttribute('href',frozen?'#i-play':'#i-pause');
    sync();
  });
  get('.mascot-info')?.addEventListener('click',()=>{
    story.showModal();
    sync();
  });
  story?.addEventListener('close',sync);
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;sync()}).observe(box);
  paint(motion.matches);
  sync();
})();
