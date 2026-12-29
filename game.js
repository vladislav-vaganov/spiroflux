(() => {
'use strict';
const $=id=>document.getElementById(id);
const TAU=Math.PI*2, clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const {sin,cos,floor,round}=Math;
const pad=(n,k=2)=>String(n).padStart(k,'0');
const dialog=document.querySelector('dialog'), sliders=['outer','drive','inner','spin'].map($);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const settings=[90,10,36,70];
let track,stage,previousBest,elapsed,impact,warning,toastUntil;
let running=false,drag=null,now=0,last=0,mode='';
let trail,phase,pen,fast=false,particles=[];
let travel,orbit,spin,ring;
let width,height,bg,dial,ink,fx,scale,origin,camera,pixel;
const instruction='Собирай кристаллы и избегай красных мин';
function read(key) { try {return localStorage.getItem('spiroflux-'+key)} catch {return null} }
function save(key,value) { try {localStorage.setItem('spiroflux-'+key,value)} catch {} }

// A campaign total and an endless-run record are different scores.
let best=+read('endless-best')||0, sound=read('sound')!=='off', aim=read('aim')==='on';
function setupSound(){
  synth.enable(sound);
  $('sound').classList.toggle('muted',!sound);
  $('sound').title = sound?'Выключить звук':'Включить звук';
  $('sound').setAttribute('aria-label',$('sound').title);
}
setupSound();
$('sound').onclick=()=>{sound=!sound;save('sound',sound?'on':'off');setupSound();synth.unlock();synth.playing(running)};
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

function stopInput(){drag=null}
function setText(el,text){
  if(el.textContent!==String(text))el.textContent=text;
}
function renderStats(){
  setText($('score'),pad(track.score,4));
  $('score').classList.toggle('big',track.score>=10000);
  setText($('best'),best);
  setText($('caught'),track.count);
  setText($('distance'),track.meters);
  setText($('time'),pad(floor(elapsed/60))+':'+pad(floor(elapsed%60)));
  setText($('multiplier'),'×'+(Math.max(1,track.chain)*(fast?2:1)));
  $('combo').style.opacity=now<toastUntil?1:0;
  if(running && track.score>best) {
    best=track.score;
    // Persist at collections, crashes and page exits, not on every frame.
    setText($('best'),best);
  }
  const state=!running?'start':track.shield?'active':track.cooldown?'cooldown':'ready';
  const launch=$('launch');
  if(launch.dataset.state!==state)launch.dataset.state=state;
  launch.classList.toggle('alert',state==='ready' && warning);
  if(state==='cooldown')launch.style.setProperty('--charge',100*(1-track.cooldown/5)+'%');
  setText(launch.querySelector('span'),state==='start'?'Старт':state==='active'?'Активен':
    state==='cooldown'?Math.ceil(track.cooldown)+' с':'Щит');
  const message=!running?instruction:track.crash?'Столкновение!':
    warning?(track.cooldown?'Опасность! Измени узор':'Опасность! Включи щит'):
    track.shield?'Щит активен':fast?'Двойная скорость и очки за кристаллы':
    'Щит можно включить пробелом или касанием';
  setText($('task'),message);
  $('task').className=track.crash||warning?'warning':track.shield?'success':'';
}
function setBoost(enabled){
  fast=enabled;synth.boost(fast);
  $('boost').classList.toggle('active',fast);
  $('boost').setAttribute('aria-pressed',String(fast));
  $('boost').title=fast?'Обычная скорость (Shift)':'Двойная скорость и очки за кристаллы (Shift)';
  $('boost').setAttribute('aria-label',$('boost').title);
}
function setAim(enabled){
  aim=enabled;
  $('aim').classList.toggle('active',aim);
  $('aim').setAttribute('aria-pressed',String(aim));
  $('aim').title=aim?'Скрыть траекторию пера':'Показать траекторию пера';
  $('aim').setAttribute('aria-label',$('aim').title);
}
function start(play){
  stopInput();
  if(!track || track.crash)track=new SpiroTrack(reduced,best>0 || Boolean(track));
  previousBest=best;
  running=play;
  toastUntil=impact=elapsed=stage=phase=travel=ring=orbit=0;
  particles=[];warning=false;
  spin=Math.PI/settings[2];
  pen=tip(mechanism(settings),orbit,spin,0);
  trail=[{...pen,dx:0,dy:0,phase:0}];
  synth.stage(0);
  if(play)synth.unlock();
  synth.playing(play);
  update();renderStats();
}
function launch(){
  if(mode||track.crash)return;
  if(!running){start(true);return}
  if(track.activate()){
    synth.shield();burst(pen,13,'#6dffeb');
    warning=false;renderStats();
  }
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
  if(mode||track.crash)return;
  const s=sliders[j], next=clamp(round(value),+s.min,+s.max);
  if(next===settings[j])return;
  settings[j]=next;
  // Re-mesh after changing tooth counts, choosing the nearest tooth.
  if(j%2===0){
    const pitch=TAU/settings[2];
    const aligned=orbit+(ring-orbit)*settings[0]/settings[2]+pitch/2;
    spin=aligned+pitch*round((spin-aligned)/pitch);
  }

  update();
}
function burst(p,num,color){
  if(reduced)return;
  for(let i=0;i<num;i++){
    const a=TAU*Math.random(), v=.12+.48*Math.random();
    particles.push({x:p.x,y:p.y,dx:cos(a)*v,dy:sin(a)*v,color,life:.45+Math.random()*.38});
  }
}

function onEvent(type,p,bonus){
  if(type==='collect'){
    toastUntil=now+1;
    $('combo').textContent='+'+bonus;
    synth.hit(track.chain,track.chain>=4);
    if(track.score>best)save('endless-best',track.score);
    burst(p,17,'#52fff6');
  }else if(type==='block'){
    synth.block();burst(p,32,'#7cffe9');
  }else{
    stopInput();warning=false;
    synth.crash();
    burst(pen,46,'#ff4968');burst(pen,20,'#fff0c1');
    save('endless-best',Math.max(best,track.score));
  }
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

function advance(dt){
  const g=mechanism(settings);
  // Sample faster than the fastest nib can cross the smallest laser.
  const steps=Math.max(1,Math.ceil(dt*240)),step=dt/steps;
  for(let i=0;i<steps;i++){
    phase+=step;
    orbit+=g.orbitRate*step;spin+=g.spinRate*step;ring+=g.ringRate*step;
    if(running){
      track.move(step);
      travel=track.x;
    }
    pen=tip(g,orbit,spin,travel);
    trail.push({...pen,dx:.011*cos(spin),dy:.011*sin(spin),phase});
    if(running){
      track.check(pen,fast,onEvent);
      if(track.crash)break;
    }
  }
  let trim=0;
  while(trail[trim].phase<phase-5.8)trim++;
  if(trim)trail.splice(0,trim);
  track.extend(width/scale);
  if(running && !track.crash){
    const danger=track.forecast((t,x)=>tip(g,orbit+g.orbitRate*t,spin+g.spinRate*t,x));
    if(danger&&!warning)synth.warning();
    warning=danger;
    const next=Math.min(9,floor(track.meters/120));
    if(next!==stage){stage=next;synth.stage(stage)}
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
  palettes[stage%palettes.length].forEach((color,i)=>g.addColorStop(i/4,color));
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

function radar(){
  const markers=$('markers');
  let i=0;
  for(const p of track.items){
    const pct=13+(p.x-travel)*11;
    if(p.spent||pct<1||pct>99)continue;
    const el=markers.children[i++]||markers.appendChild(document.createElement('i'));
    el.className=p.lit?'lit':p.kind;
    el.style.left=pct+'%';
  }
  while(markers.children.length>i)markers.lastChild.remove();
}
function route(){
  const c=dial;
  const gems=track.items.filter(p=>p.kind==='gem');
  c.save();
  c.setLineDash([.018,.043]);
  c.strokeStyle='#6ccaff79';c.lineWidth=.006;c.lineCap='round';
  c.beginPath();
  let prev=gems[0];
  c.moveTo(prev.x,prev.y);
  for(let i=1;i<gems.length;i++){
    const p=gems[i],mid=(p.x+prev.x)/2;
    c.bezierCurveTo(mid,prev.y,mid,p.y,p.x,p.y);
    prev=p;
  }
  c.stroke();c.setLineDash([]);
  for(let i=0;i<gems.length-1;i++){
    const a=gems[i],b=gems[i+1];
    if(b.x-a.x>1.3)continue;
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
  if(!running||track.crash)return;
  const dots=aim?80:warning?65:20;
  for(let i=1;i<=dots;i++){
    const t=i*.02;
    const q=tip(g,orbit+g.orbitRate*t,spin+g.spinRate*t,track.positionAfter(t));
    if(i%2===0)dot(c,q.x,q.y,.009,warning?'#ff8b99':'#96edffac');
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

  if(warning && !track.crash){
    const r=.092+(reduced?0:.013*sin(now*10));
    for(let i=0;i<4;i++)arc(c,pen.x,pen.y,r,'#ff4962',.012,i*TAU/4+.16,(i+1)*TAU/4-.16);
  }
  if(track.shield){
    const radius=.116+.008*sin(now*7);
    glow(c,pen.x,pen.y,.19,'#32ffd7b3');
    arc(c,pen.x,pen.y,radius,'#57ffe7',.009);
    arc(c,pen.x,pen.y,radius+.025,'#b3ffea',.013,-TAU/4,TAU*(track.shield/2-.25));
  }
  track.items.forEach((p,i)=>{
    const x=(p.x-camera)*scale+origin;
    if(p.spent||x<-.45*scale||x>width+.45*scale)return;
    if(p.kind==='gem')crystal(p,i,dt);
    else paintHazard(c,p,now,reduced);
  });
  if(track.crash && !reduced){
    c.globalAlpha=clamp(1-impact*1.7);
    arc(c,pen.x,pen.y,.08+impact*.77,'#ff5868',.018);
    glow(c,pen.x,pen.y,.42,'#ff2b46aa');
    c.globalAlpha=1;
  }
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
  const lead=(width*.41-origin)/scale;
  camera=travel-lead*(1-Math.exp(-travel/(lead*1.35)));
  paintLandscape(bg,innerWidth,innerHeight,reduced?0:camera*scale);
  for(const c of [dial,ink,fx]){
    c.setTransform(pixel,0,0,pixel,0,0);
    c.clearRect(0,0,width,height);
    c.translate(origin-camera*scale,height/2);c.scale(scale,scale);
  }
  radar();route();drawCurve();effects(dt);
}

function frame(ms){
  const dt=clamp((ms-last)/1000,0,.065);last=ms;
  if(!mode && fx && scale>0){
    now+=dt;
    if(track.crash){
      impact+=dt;
      if(impact>=.58)openModal('over');
    }else{
      if(running)elapsed+=dt;
      advance(dt*(fast?2:1));
    }
    renderStats();paint(dt);
  }
  requestAnimationFrame(frame);
}

function openModal(type){
  if(mode||track.crash&&type!=='over')return;
  mode=type;stopInput();synth.playing(false);
  const end=type==='over', help=type==='help';
  dialog.querySelector('h1').textContent=end?'Заезд окончен':help?'Как играть':'Пауза';
  const newBest=end&&track.score>previousBest;
  const reason=track.crash?.kind==='gate'?'Перо задело лазер':'Перо задело мину';
  $('copy').innerHTML=help?
    '<b>Собирай золото кончиком пера.</b> Пропуски не останавливают заезд. За метр получаешь 1 очко, за кристалл — 100. Собери следующий за 3,5 секунды игрового времени, чтобы увеличить множитель до ×5.'+
    '<p>Красные мины и лазеры опасны только для пера. Шестерни и след могут проходить сквозь них. При угрозе измени узор или включи <b>щит на 2 игровые секунды</b>. На перезарядку уйдёт ещё 5 секунд.</p>'+
    '<p>Пробел запускает заезд. На ходу пробел или касание поля включает щит. Молния или Shift удваивает скорость игры и очки за кристаллы. Прицел показывает будущую траекторию.</p>'+
    'Меняй размер и обороты ползунками. Для малой шестерни используй стрелки или веди по полю вбок и вверх-вниз. Для кольца — A/D и W/S.':
    (end?'<div class="reason">'+reason+'</div>':'')+
    '<div class="result">'+track.score+'</div>'+
    (newBest?'<div class="new">Новый рекорд!</div>':'Рекорд · '+best)+
    '<div id="summary"><span>Дистанция<b>'+track.meters+' м</b></span><span>Кристаллы<b>'+track.count+'</b></span><span>Время<b>'+$('time').textContent+'</b></span></div>';
  $('go').textContent=end?'Ещё заезд':help?'Понятно':'Продолжить';
  $('again').hidden=!end;
  dialog.showModal();
}
function resume(replay=false){
  const end=mode==='over';
  mode='';dialog.close();
  if(end){setBoost(false);start(replay)}
  else synth.playing(running);
}
$('help').onclick=()=>openModal('help');
$('pause').onclick=()=>openModal('pause');
$('go').onclick=()=>resume(true);
$('again').onclick=()=>resume();
dialog.oncancel=e=>{e.preventDefault();resume()};
$('launch').onclick=launch;
$('boost').onclick=()=>{if(!track.crash&&!mode)setBoost(!fast)};
$('aim').onclick=()=>{setAim(!aim);save('aim',aim?'on':'off')};
sliders.forEach((s,j)=>s.oninput=()=>{
  if(track.crash||mode)s.value=settings[j];else change(j,s.valueAsNumber);
});
$('play').onpointerdown=e=>{
  if(e.button!==0||drag||mode||track.crash)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:settings.slice(),moved:false};
};
$('play').onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
  drag.moved=true;
  change(2,drag.start[2]+(e.clientX-drag.x)*13/scale);
  change(3,drag.start[3]-(e.clientY-drag.y)*32/scale);
};
$('play').onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  if(!drag.moved && running)launch();
  drag=null;
};
$('play').onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
const keyMap={KeyA:[0,-1],KeyD:[0,1],KeyW:[1,1],KeyS:[1,-1],
  ArrowLeft:[2,-1],ArrowRight:[2,1],ArrowUp:[3,1],ArrowDown:[3,-1]};

window.addEventListener('keydown',e=>{
  if(mode||e.metaKey||e.altKey||e.ctrlKey)return;
  if(e.key==='Escape'){e.preventDefault();if(!e.repeat)openModal('pause');return}
  if(e.code==='Space' && (running || !e.target.matches('button:focus-visible'))){
    e.preventDefault();if(!e.repeat)launch();return;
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
window.addEventListener('pagehide',()=>save('endless-best',best));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&running){
    save('endless-best',best);
    if(!mode&&!track.crash)openModal('pause');
  }
});
start(false);setAim(aim);
window.addEventListener('resize',resize);
resize();requestAnimationFrame(frame);
})();
