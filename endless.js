(() => {
  'use strict';
  // Distances are measured in units of 10 m. Accelerate gently for 100 s,
  // then stay at cruise speed. Prediction and movement use the same clock.
  function position(t) {
    const ramp = Math.min(t, 100);
    return .48*t + .0038*ramp*(t-ramp/2);
  }

  function crystal(x, y, sway=0) {
    return {kind:'gem', x, base:y, y, sway, radius:.14, half:0, lit:false, pulse:0};
  }
  function hazard(x, y, half=0, sway=0) {
    return {kind:half?'gate':'mine', x, base:y, y, half, sway, radius:half ? .065 : .12, spent:false};
  }
  function height(p, t) {
    return p.base + p.sway*Math.sin(1.7*t+p.x*3);
  }
  // Point against a vertical capsule. A mine is a capsule of zero length.
  function touches(p, tip, y) {
    const dx = p.x-tip.x;
    const dy = Math.max(0, Math.abs(y-tip.y)-p.half);
    const r = p.radius + (p.kind==='gem' ? 0 : .021);
    return dx*dx + dy*dy <= r*r;
  }

  class Track {
    constructor(reduced, variedStart=false, random=Math.random) {
      this.random=random;
      this.reduced=reduced;
      this.time=0;
      this.x=0;
      this.count=0;
      this.points=0;
      this.chain=0;
      this.lastHit=-Infinity;
      this.protectedUntil=0;
      this.readyAt=0;
      this.crash=null;
      // The opening offers some practice before the first risky crossing.
      this.items=[
        crystal(1.37,-.38),crystal(2.03,.29),crystal(2.83,.56),
        hazard(3.38,-.60),crystal(4.36,-.38),crystal(5.18,.32),
        crystal(5.82,.57),hazard(6.45,-.32)
      ];
      if(variedStart){
        // Keep the first pickup within reach but vary the opening on replays.
        const side=random()<.5 ? 1 : -1;
        this.items=[
          crystal(1.37,-.38),crystal(2.07,.42*side),
          crystal(2.81,.18+random()*.46),hazard(3.55,-.57+random()*.18),
          crystal(4.29,-.5*side),crystal(4.95,.64*random()-.32),
          crystal(5.77,.5*side),hazard(6.5+random(),random()-.5)
        ];
      }
      this.extend();
    }

    positionAfter(t) {return position(this.time+t)}
    get meters() {return Math.floor(this.x*10)}
    get score() {return this.meters+this.points}
    get shield() {return Math.max(0,this.protectedUntil-this.time)}
    get cooldown() {return Math.max(0,this.readyAt-this.time)}

    activate() {
      if (this.crash || this.cooldown>0) return false;
      this.protectedUntil=this.time+2;
      this.readyAt=this.time+7;
      return true;
    }

    extend(visible=12) {
      // Retire everything behind the camera. No finish line or lap reset.
      const keep=Math.max(6,visible*.6);
      while (this.items[0].x < this.x-keep) this.items.shift();
      const rand=this.random;
      while (this.items.at(-1).x < this.x+Math.max(12,visible+2)) {
        const last=this.items.at(-1).x;
        const difficulty=Math.min(1,last/75);
        const gap=3.45-1.6*difficulty+rand()*1.05;
        const end=last+gap;
        const gems=Math.max(1,Math.floor(gap/(.68+.17*rand()))-1);
        const bend=rand()*Math.PI*2;
        for(let i=1;i<=gems;i++) {
          const y=Math.sin(bend+i*(.85+rand()*.65))*(.36+rand()*.28);
          const sway=!this.reduced && rand()<difficulty*.6 ? .13 : 0;
          this.items.push(crystal(last+gap*i/(gems+1),y,sway));
        }
        // Never stack hazards at the same x. Lasers leave a wide bypass.
        const half=end>11 && rand()<.22+difficulty*.36 ? .14+.13*rand() : 0;
        const sway=!this.reduced && rand()<difficulty*.65 ? .1+.09*rand() : 0;
        const y=(rand()*2-1)*(half ? .45 : .64);
        this.items.push(hazard(end,y,half,sway));
      }
      for(const p of this.items)if(!p.lit)p.y=height(p,this.time);
    }

    move(step) {
      if(this.crash)return;
      this.time+=step;
      this.x=position(this.time);
      if(this.time-this.lastHit>3.5)this.chain=0;
    }

    check(tip, fast, onEvent) {
      if(this.crash)return;
      for(const p of this.items) {
        if(p.spent || p.lit || Math.abs(p.x-tip.x)>.17 || !touches(p,tip,height(p,this.time)))continue;
        p.y=height(p,this.time);
        if(p.kind==='gem') {
          p.lit=true;
          p.pulse=1;
          this.count++;
          this.lastHit=this.time;
          this.chain=Math.min(5,this.chain+1);
          const bonus=100*this.chain*(fast?2:1);
          this.points+=bonus;
          onEvent('collect',p,bonus);
        } else if(this.shield>0) {
          p.spent=true;
          onEvent('block',p);
        } else {
          this.crash=p;
          onEvent('crash',p);
          break;
        }
      }
    }

    forecast(tipAt) {
      const near=this.items.filter(p=>!p.spent && !p.lit && p.x>=this.x-1.3 && p.x<=this.x+2.6);
      for(const p of this.items){p.aligned=false;p.warning=false}
      let danger=false;
      for(let j=1;j<=180;j++){
        const ahead=j/120, time=this.time+ahead;
        const q=tipAt(ahead,position(time));
        for(const p of near){
          if(Math.abs(p.x-q.x)>.17 || !touches(p,q,height(p,time)))continue;
          if(p.kind==='gem')p.aligned=true;
          else if(time>=this.protectedUntil){p.warning=true;danger=true}
        }
      }
      return danger;
    }
  }
  window.SpiroTrack=Track;
})();
