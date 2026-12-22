(() => {
'use strict';
const $=id=>document.getElementById(id);
const TAU=Math.PI*2, clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const {sin,cos,hypot,floor,round}=Math;
const pad=(n,k=2)=>String(n).padStart(k,'0');
const dialog=document.querySelector('dialog'), sliders=['outer','drive','inner','spin'].map($);
const levels=window.spiroLevels;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let index,goal,targets,settings,score,elapsed,hinted,won,transition;
let running=false,drag=null,now=0,last=0,mode='',remix=false;
let trail,phase,pen,combo,lastHit,pending,fast,particles=[];
let travel,pace,finish,lap,orbit,spin,ring;
let width,height,bg,dial,ink,fx,scale,origin,camera,pixel;
const instruction='Настрой шестерни и нажми «Старт»';
function read(key) { try {return localStorage.getItem('spiroflux-'+key)} catch {return null} }
function save(key,value) { try {localStorage.setItem('spiroflux-'+key,value)} catch {} }
let best = +read('best') || 0, sound=read('sound')!=='off';
function setupSound(){
  synth.enable(sound);
  $('sound').classList.toggle('muted',!sound);
  $('sound').title = sound?'Выключить звук':'Включить звук';
  $('sound').setAttribute('aria-label',$('sound').title);
}
setupSound();
$('sound').onclick=()=>{sound=!sound;save('sound',sound?'on':'off');setupSound();synth.unlock();synth.playing(running)};
$('steps').innerHTML='<i></i>'.repeat(10);

// Both angular speeds are independent. The contact point has the same
// tangential velocity on each gear, which determines the carrier speed.
function mechanism([N,drive,n,rpm]){
  const outer=N/86, inner=n/86;
  return {outer,inner,outerTeeth:N,innerTeeth:n,penRadius:.82*inner,
    ringRate:-drive*TAU/60, spinRate:-rpm*TAU/60,
    orbitRate:(n*rpm-N*drive)/(N-n)*TAU/60};
}
function tip(g,angle,rotation,x){
  const radius=g.outer-g.inner;
  return {x:x+radius*cos(angle)+g.penRadius*cos(rotation),
          y:radius*sin(angle)+g.penRadius*sin(rotation)};
}
function predict(g,t){
  return tip(g,g.orbitRate*t,g.spinRate*t+Math.PI/g.innerTeeth,t*pace);
}
function makeRoute(count){
  const g=mechanism(goal);
  const route=[];
  for(let i=0;i<count;i++){
    const x=Math.max(1.48+i*(1.07+.045*(index%4)),i?route[i-1].x+.77:0);
    const y=(i%2===0?-1:1)*(.35+.15*sin(i*3+index*.8));
    let best=Infinity,chosen;
    for(let j=0;j<=640;j++){
      const t=(x-1.10+j*2.2/640)/pace;
      const p=predict(g,t);
      if(p.x<1.17 || (i && p.x-route[i-1].x<.58))continue;
      const err=hypot((p.x-x)*1.5,p.y-y);
      if(err<best){best=err;chosen={...p,at:t}}
    }
    // A moving crystal crosses its nominal position at the solution time.
    const sway=!reduced && index>=5 && (index+i)%3<=floor(index/40) ? .06+.08*index/100 : 0;
    route.push({...chosen,base:chosen.y,sway,lit:false,pulse:0});
  }
  return route;
}
function stopInput(){drag=null}
function renderScore(){
  $('score').textContent=pad(score+pending,4);
  $('score').classList.toggle('big',score+pending>=10000);
  $('best').textContent=best;
}
function setBoost(enabled){
  fast=enabled;synth.boost(fast);
  $('boost').classList.toggle('active',fast);
  $('boost').setAttribute('aria-pressed',String(fast));
  $('boost').title=fast?'Обычная скорость (Shift)':'Ускорить время вдвое (Shift)';
  $('boost').setAttribute('aria-label',$('boost').title);
}
function resetStroke(){
  phase=travel=ring=orbit=0;
  spin=Math.PI/settings[2];
  pen=tip(mechanism(settings),orbit,spin,0);
  trail=[{...pen,dx:0,dy:0,phase:0}];
  for(const p of targets)if(!p.lit)p.y=crystalY(p,0);
  $('fill').style.width='0%';
}
function level(i,repeat=false){
  index=i;
  const [a,b,count,u,v]=levels[i];
  pace=.43+.19*index/99;
  if(!repeat){
    goal=index===0?[90,10,36,68]:[76+round(u*20),2+a%10,25+round(v*18),49+(a+3*b+index)%39];
    if(remix)goal=[76+floor(Math.random()*21),floor(Math.random()*11),27+floor(Math.random()*15),55+floor(Math.random()*33)];
  }
  settings=index===0?[90,10,36,70]:[84+a%11,5+b%7,29+a%12,56+(b*3)%29];
  targets=makeRoute(count);
  finish=targets[count-1].x+1.17;
  elapsed=transition=combo=pending=lap=0;lastHit=-Infinity;
  running=won=hinted=false;particles=[];stopInput();
  setBoost(false);
  synth.stage(floor(index/10));
  $('caught').textContent=0;$('caught').style.color='';
  $('combo').textContent='';$('time').textContent='00:00';
  renderScore();
  $('total').textContent=count;$('level').textContent=pad(index+1);
  [...$('steps').children].forEach((el,j)=>el.classList.toggle('lit',j<=index%10));
  $('markers').innerHTML=targets.map(p=>'<i style="left:'+100*p.x/finish+'%"></i>').join('');
  $('task').textContent=instruction;$('task').className='';
  $('hint').className=''; $('hint').setAttribute('aria-pressed','false');
  $('launch').className='';$('launch').querySelector('span').textContent='Старт';
  $('launch').disabled=false;
  resetStroke();update();
}
function update(){
  sliders.forEach((s,j)=>{
    const value=settings[j];
    s.value=value;
    s.style.setProperty('--v',(value-s.min)/(s.max-s.min)*100+'%');
    const label=value+(j%2?' об/мин':' зуб.');
    s.setAttribute('aria-valuetext',label);
    $(s.id+'Out').textContent=label;
  });
}
function change(j,value){
  if(mode||won)return;
  const s=sliders[j], next=clamp(round(value),+s.min,+s.max);
  if(next===settings[j])return;
  settings[j]=next;
  // Re-mesh after changing tooth counts, choosing the nearest tooth.
  if(j%2===0){
    const pitch=TAU/settings[2];
    const aligned=orbit+(ring-orbit)*settings[0]/settings[2]+pitch/2;
    spin=aligned+pitch*round((spin-aligned)/pitch);
  }
  $('hint').className='';$('hint').setAttribute('aria-pressed','false');
  $('task').textContent=running?'Собирай кристаллы кончиком пера':instruction;
  update();
}
function run(){
  if(won||mode)return;
  synth.unlock();synth.playing(true);
  running=true;lap++;combo=0;lastHit=-Infinity;
  $('combo').textContent='';
  resetStroke();particles=[];
  $('launch').className='moving';$('launch').querySelector('span').textContent='Заново';
  $('task').textContent=lap===1?'Собирай кристаллы кончиком пера':'Заезд '+lap+' · Собери оставшиеся кристаллы';
}
function burst(p,num,color){
  if(reduced)return;
  for(let i=0;i<num;i++){
    const a=TAU*Math.random(), v=.12+.48*Math.random();
    particles.push({x:p.x,y:p.y,dx:cos(a)*v,dy:sin(a)*v,color,life:.45+Math.random()*.38});
  }
}
function collect(p){
  p.lit=true;p.pulse=1;
  combo=elapsed-lastHit<2.4?Math.min(combo+1,5):1;lastHit=elapsed;
  pending+=combo*100;
  const count=targets.filter(t=>t.lit).length;
  $('caught').textContent=count;
  $('markers').children[targets.indexOf(p)].className='lit';
  $('caught').style.color='#59fff3';
  $('combo').style.opacity=1;
  $('combo').textContent=(combo>1?'×'+combo+'  ':'')+'+'+combo*100;
  renderScore();
  synth.hit(combo,combo>=4);
  burst(p,17,'#52fff6');
  if(count===targets.length)complete();
}
function complete(){
  won=true;stopInput();synth.level();
  $('launch').disabled=true;$('fill').style.width='100%';
  const bonus=hinted?0:Math.max(0,500-floor(elapsed*10));
  const points=pending+bonus;
  score+=points;pending=0;
  if(score>best){best=score;save('best',best)}
  save('progress',JSON.stringify({next:(index+1)%levels.length,score:index===levels.length-1?0:score,remix}));
  renderScore();
  $('task').className='success';$('task').textContent='Уровень пройден  ·  +'+points;
  for(const p of targets)burst(p,32,'#ffde70');
}
function resize(){
  pixel=Math.min(2,window.devicePixelRatio||1);
  const rect=$('play').getBoundingClientRect();
  width=rect.width;height=rect.height;
  scale=Math.min(height/2.57,width*.279);
  origin=Math.max(1.245*scale,width*.283);
  function init(id,w=width,h=height){
    const canvas=$(id);
    canvas.width=round(w*pixel);canvas.height=round(h*pixel);
    const c=canvas.getContext('2d');c.scale(pixel,pixel);
    return c;
  }
  bg=init('sky',innerWidth,innerHeight);
  dial=init('dial');ink=init('pattern');fx=init('play');
  if(scale>0)paint(0);
}
function line(ctx,x1,y1,x2,y2,c,w){
  ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
}
function arc(ctx,x,y,r,c,width,start=0,end=TAU){
  ctx.beginPath();ctx.arc(x,y,r,start,end);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();
}
function dot(ctx,x,y,r,c){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=c;ctx.fill();
}
function glow(ctx,x,y,r,color){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function crystalY(p,t){return p.base+p.sway*sin((t-p.at)*1.85)}
function hitRadius(){return .134-.044*index/99}
function advance(dt){
  const g=mechanism(settings);
  const steps=Math.max(1,Math.ceil(dt*240)),step=dt/steps;
  for(let i=0;i<steps;i++){
    phase+=step;
    orbit+=g.orbitRate*step;spin+=g.spinRate*step;ring+=g.ringRate*step;
    if(running&&!won)travel+=pace*step;
    pen=tip(g,orbit,spin,travel);
    trail.push({...pen,dx:.011*cos(spin),dy:.011*sin(spin),phase});
    if(running&&!won){
      for(const p of targets){
        if(p.lit)continue;
        p.y=crystalY(p,phase);
        if(hypot(pen.x-p.x,pen.y-p.y)<hitRadius())collect(p);
      }
    }
  }
  let trim=0;
  while(trail[trim].phase<phase-5.8)trim++;
  if(trim)trail.splice(0,trim);
  if(running&&!won){
    $('fill').style.width=100*travel/finish+'%';
    if(travel>=finish){
      lap++;combo=0;lastHit=-Infinity;
      $('combo').textContent='';
      $('task').textContent='Заезд '+lap+' · Измени размер или скорость';
      resetStroke();particles=[];
    }
  }
}
const palettes=[
  ['#00ffeb','#00d5ff','#4465ff','#ab45ff','#ff3ed7'],
  ['#4fffee','#14ffcb','#00b9ff','#596aff','#b259ff'],
  ['#59baff','#8661ff','#db47ff','#ff3dac','#ff8741'],
  ['#fff48e','#ff9845','#ff4382','#e53eff','#666fff'],
  ['#97ff65','#13ffa4','#00d6ee','#5585ff','#b581ff']
];
function drawCurve(){
  const c=ink;
  const g=c.createLinearGradient(travel-1,-.55,travel+.93,.62);
  palettes[(index+floor(index/10))%palettes.length].forEach((color,i)=>g.addColorStop(i/4,color));
  c.save();
  c.lineJoin='round';c.lineCap='round';
  c.globalCompositeOperation='lighter';
  // Draw only the arc behind the moving tip, fading its oldest section.
  let start=0;
  for(let band=0;band<=8;band++){
    const cutoff=phase-(band===8?0:5.8-.29*(band+1));
    let end=start;
    while(end+1<trail.length && trail[end+1].phase<=cutoff)end++;
    if(end===start)continue;
    const alpha=(band+1)/9;
    const path=new Path2D(), strands=new Path2D();
    for(let i=start;i<=end;i++){
      const p=trail[i];path.lineTo(p.x,p.y);
    }
    for(const d of [-2,-1,1,2]){
      for(let i=start;i<=end;i++){
        const p=trail[i],x=p.x+d*p.dx,y=p.y+d*p.dy;
        if(i===start)strands.moveTo(x,y);else strands.lineTo(x,y);
      }
    }
    c.strokeStyle=g;
    for(const [w,a] of [[.078,.055],[.038,.12],[.018,.29],[.009,1]]){
      c.globalAlpha=alpha*a;c.lineWidth=w;c.stroke(path);
    }
    c.lineWidth=.004;c.globalAlpha=alpha*.47;c.stroke(strands);
    c.strokeStyle='#d5ffff';c.globalAlpha=.78*alpha;c.lineWidth=.0038;c.stroke(path);
    start=end;
  }
  c.restore();
}
function crystal(p,i,dt){
  const c=fx, active=p.lit, hue=active?'#38ffdc':'#ffb321';
  const unit=Math.max(.001, Math.min(.20/scale,.00165));
  c.save();c.translate(p.x,p.y);c.scale(unit,unit);
  const wave=reduced?0:sin(now*2.7+i*2);
  glow(c,0,0,132+wave*11,hue+'99');
  if(p.pulse>0){
    p.pulse=Math.max(0,p.pulse-dt*1.7);
    c.globalAlpha=p.pulse;
    arc(c,0,0,60+150*(1-p.pulse),hue,5);
    c.globalAlpha=1;
  }
  const radius=68+3*wave;
  dot(c,0,0,radius,active?'#033843ed':'#26172cc7');
  arc(c,0,0,radius,hue,4);
  arc(c,0,0,radius+14,hue+'70',2.4);
  if(p.aligned && !active && running){
    for(let j=0;j<3;j++){
      const a=j*TAU/3+(reduced?0:now*2);
      arc(c,0,0,radius+24,'#78ffec',6,a,a+1.32);
    }
  }
  glow(c,0,0,64,hue+'88');
  function poly(color,...coords){
    c.fillStyle=color;c.beginPath();
    for(let j=0;j<coords.length;j+=2)c.lineTo(coords[j],coords[j+1]);
    c.closePath();c.fill();
  }
  poly(active?'#cdfff3':'#ffffab',0,-56,37,0,0,56,-37,0);
  poly(active?'#26ffb3':'#ffc00e',0,-56,37,0,0,0);
  poly(active?'#08c4b8':'#ff7416',0,56,37,0,0,0);
  poly(active?'#59ffe2':'#ffe236',0,56,-37,0,0,0);
  poly('#ffffdf',0,-35,16,0,0,29,-16,0);
  c.restore();
}
function route(){
  const c=dial;
  // The dotted guide connects waypoints, not the pen trajectory.
  c.save();
  c.setLineDash([.018,.043]);
  c.strokeStyle='#6ccaff79';c.lineWidth=.006;c.lineCap='round';
  c.beginPath();c.moveTo(.99,0);
  let prev={x:.99,y:0};
  for(const p of targets){
    const mid=(p.x+prev.x)/2;
    c.bezierCurveTo(mid,prev.y,mid,p.y,p.x,p.y);
    prev=p;
  }
  c.lineTo(finish,prev.y);c.stroke();c.setLineDash([]);
  for(let i=0;i<targets.length-1;i++){
    const a=targets[i],b=targets[i+1];
    const angle=Math.atan2(2*(b.y-a.y),b.x-a.x);
    c.save();c.translate((a.x+b.x)/2,(a.y+b.y)/2);c.rotate(angle);
    for(const x of [-.04,.01]){
      line(c,x,-.036,x+.036,0,'#8dcfffbb',.009);
      line(c,x,.036,x+.036,0,'#8dcfffbb',.009);
    }
    c.restore();
  }
  c.restore();
  const g=mechanism(settings);
  c.save();c.translate(travel,0);
  paintGears(c,{...g,orbit,ring,spin,penAngle:spin,fast});
  c.restore();
  // Check only the upcoming flight of the nib for aiming feedback.
  for(const p of targets)p.aligned=false;
  if(!running||won)return;
  for(let i=1;i<=88;i++){
    const t=i*.02;
    const q=tip(g,orbit+g.orbitRate*t,spin+g.spinRate*t,travel+t*pace);
    if(i<=24 && i%2===0)dot(c,q.x,q.y,.009,'#96edffac');
    for(const p of targets)if(!p.lit && hypot(q.x-p.x,q.y-crystalY(p,phase+t))<hitRadius())p.aligned=true;
  }
}
function effects(dt){
  const c=fx;
  c.globalCompositeOperation='lighter';
  const color=fast?'#ff8b38':'#4dedff';
  glow(c,pen.x,pen.y,.19,color+'d9');
  glow(c,pen.x,pen.y,.085,'#ffffffcd');
  for(let j=0;j<Math.min(32,trail.length);j++){
    const p=trail[trail.length-1-j];
    dot(c,p.x,p.y,.015*(1-j/33),color+'96');
  }
  dot(c,pen.x,pen.y,.024,'#ffffff');
  arc(c,pen.x,pen.y,.045,'#ffffffbf',.004);
  if(!reduced){
    const len=.09+.02*sin(now*7);
    line(c,pen.x-len,pen.y,pen.x+len,pen.y,'#c7ffff99',.004);
    line(c,pen.x,pen.y-len,pen.x,pen.y+len,'#c7ffff99',.004);
  }
  c.globalCompositeOperation='source-over';
  targets.forEach((p,i)=>crystal(p,i,dt));
  for(const p of particles){
    p.life-=dt;p.x+=p.dx*dt;p.y+=p.dy*dt;
    c.globalAlpha=clamp(p.life*2);
    line(c,p.x,p.y,p.x+p.dx*.045,p.y+p.dy*.045,p.color,.009);
  }
  particles=particles.filter(p=>p.life>0);c.globalAlpha=1;
}
function paint(dt){
  if(scale<=0)return;
  // Advance the mechanism across the viewport, then let the camera follow.
  const lead=(width*.48-origin)/scale;
  camera=travel-lead*(1-Math.exp(-travel/(lead*1.35)));
  paintLandscape(bg,innerWidth,innerHeight,reduced?0:camera*scale);
  for(const c of [dial,ink,fx]){
    c.setTransform(pixel,0,0,pixel,0,0);
    c.clearRect(0,0,width,height);
    c.translate(origin-camera*scale,height/2);c.scale(scale,scale);
  }
  route();drawCurve();effects(dt);
}
function frame(ms){
  const dt=clamp((ms-last)/1000,0,.065);last=ms;
  if(!mode && fx){
    now+=dt;
    if(won){
      transition+=dt;
      if(transition>=1.18){
        if(index+1===levels.length)openModal('finish');
        else level(index+1);
      }
    }else{
      if(running){
        elapsed+=dt;
        if(combo && elapsed-lastHit>2.4){
          $('combo').style.opacity=0;combo=0;
        }
      }
      advance(dt*(fast?2:1));
    }
    const time=pad(floor(elapsed/60))+':'+pad(floor(elapsed%60));
    if($('time').textContent!==time)$('time').textContent=time;
    paint(dt);
  }
  requestAnimationFrame(frame);
}
function openModal(type){
  mode=type;stopInput();synth.playing(false);
  const end=type==='finish', help=type==='help';
  const reset=type==='reset';
  dialog.querySelector('h1').textContent=end?'Все 100 уровней пройдены':help?'Как играть':reset?'Начать сначала?':'Пауза';
  $('copy').innerHTML=end?'<b>'+score+' очков</b><p>Рекорд на этом устройстве — '+best+'</p>':help?
    'До старта перо рисует на месте. Чем больше зубьев, тем крупнее шестерня. Меняй обороты, чтобы увидеть, как перестраиваются лепестки.<p>Нажми <b>Старт</b> и собирай кристаллы кончиком пера. Настройки работают и на ходу. Дуги вокруг кристалла означают, что перо пройдёт рядом.</p><p>Если что-то пропустишь, начнётся новый заезд. Собранные кристаллы сохранятся. Молния ускоряет время, лампочка подбирает настройки и отключает бонус за скорость.</p>Стрелки меняют размер и скорость малой шестерни, A/D и W/S — кольца. Пробел запускает заезд.':
    reset?'Прогресс этой партии сбросится. Рекорд сохранится.':'Уровень '+pad(index+1)+' · '+(score+pending)+' очков';
  $('go').textContent=end?'Играть с новыми узорами':help?'Понятно':reset?'Отмена':'Продолжить';
  $('again').hidden=type!=='pause'&&!reset;
  $('again').textContent=reset?'Сбросить прогресс':'Начать с первого уровня';
  $('restart').hidden=type!=='pause'||won;
  if(!dialog.open)dialog.showModal();
}
function resume(reset=false){
  if(reset||mode==='finish'){
    remix=mode==='finish';score=0;level(0);
    save('progress',JSON.stringify({next:0,score,remix}));
  }
  mode='';dialog.close();synth.playing(running);
}
$('restart').onclick=()=>{level(index,true);resume()};
$('boost').onclick=()=>{if(!won&&!mode)setBoost(!fast)};
$('help').onclick=()=>openModal('help');
$('pause').onclick=()=>openModal('pause');
$('go').onclick=()=>resume();
$('again').onclick=()=>mode==='reset'?resume(true):openModal('reset');
dialog.oncancel=e=>{e.preventDefault();resume()};
$('launch').onclick=run;
$('hint').onclick=()=>{
  if(won||mode)return;
  hinted=true;settings=goal.slice();update();
  if(running)run();else resetStroke();
  $('hint').className='active';$('hint').setAttribute('aria-pressed','true');
  $('task').textContent=running?'Подсказка включена · Следи за пером':'Настройки подобраны · Нажми «Старт»';
};
sliders.forEach((s,j)=>s.oninput=()=>{
  if(won||mode)s.value=settings[j];else change(j,s.valueAsNumber);
});
$('play').onpointerdown=e=>{
  if(e.button!==0||drag||mode||won)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:settings.slice()};
};
$('play').onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  change(2,drag.start[2]+(e.clientX-drag.x)*13/scale);
  change(3,drag.start[3]-(e.clientY-drag.y)*32/scale);
};
$('play').onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
const keyMap={KeyA:[0,-1],KeyD:[0,1],KeyW:[1,1],KeyS:[1,-1],
  ArrowLeft:[2,-1],ArrowRight:[2,1],ArrowUp:[3,1],ArrowDown:[3,-1]};
window.addEventListener('keydown',e=>{
  if(mode||e.metaKey||e.altKey||e.ctrlKey)return;
  if(e.key==='Escape'){e.preventDefault();if(!e.repeat)openModal('pause');return}
  if(e.code==='Space' && !e.target.matches('button:focus-visible')){
    e.preventDefault();if(!e.repeat)run();return;
  }
  if(e.key==='Shift'&&!e.repeat){$('boost').click();return}
  if(e.target.matches('input')&&e.key.startsWith('Arrow'))return;
  const action=keyMap[e.code];
  if(action){
    e.preventDefault();
    const [j,d]=action;
    change(j,settings[j]+d);
  }
});
window.addEventListener('blur',stopInput);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&running&&!mode&&!won)openModal('pause');
});
let progress;
try{progress=JSON.parse(read('progress'))}catch{}
if(!Number.isInteger(progress?.next)||!levels[progress.next]||!Number.isSafeInteger(progress.score)||progress.score<0){
  progress={next:0,score:0};
}
score=progress.score;remix=Boolean(progress.remix);level(progress.next);
window.addEventListener('resize',resize);
resize();requestAnimationFrame(frame);
})();
