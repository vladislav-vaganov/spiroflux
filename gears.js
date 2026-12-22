(() => {
  'use strict';
  const {sin,cos,PI}=Math, TAU=2*PI;
  const cache=new Map();

  // All paths have unit pitch radius. A tooth is centred on the positive
  // x axis, so visual engagement follows the simulated angles exactly.
  function geometry(n,internal){
    const key=internal?-n:n;
    if(cache.has(key))return cache.get(key);
    const pitch=TAU/n, dir=internal?-1:1;
    const root=1-dir*2.08/n, tip=1+dir*1.8/n;
    const body=new Path2D(), ticks=new Path2D(), windows=new Path2D();
    for(let i=0;i<n;i++){
      const a=i*pitch;
      for(const [u,r] of [[-.36,root],[-.225,1+dir*.62/n],[-.168,tip],
                          [.168,tip],[.225,1+dir*.62/n],[.36,root]]){
        const t=a+pitch*u;
        body.lineTo(r*cos(t),r*sin(t));
      }
      const u=1+3.45/n, v=1+(i%5===0?6.6:5)/n;
      ticks.moveTo(u*cos(a),u*sin(a));
      ticks.lineTo(v*cos(a),v*sin(a));
    }
    body.closePath();
    if(internal){
      body.moveTo(1+7.5/n,0);
      body.arc(0,0,1+7.5/n,0,TAU);
    }else{
      const spokes=n<31?5:6;
      for(let j=0;j<spokes;j++){
        const a=TAU*j/spokes, b=TAU*(j+1)/spokes;
        const r=1-6.15/n;
        windows.moveTo(.325*cos(a+.255),.325*sin(a+.255));
        windows.lineTo(r*cos(a+.098),r*sin(a+.098));
        windows.arc(0,0,r,a+.098,b-.098);
        windows.lineTo(.325*cos(b-.255),.325*sin(b-.255));
        windows.arc(0,0,.325,b-.255,a+.255,true);
        windows.closePath();
        const t=(a+b)*.5,h=1-4.1/n;
        windows.moveTo(h*cos(t)+1.08/n,h*sin(t));
        windows.arc(h*cos(t),h*sin(t),1.08/n,0,TAU);
      }
      body.addPath(windows);
    }
    const result={body,ticks,windows};
    cache.set(key,result);
    return result;
  }

  window.paintGears=(ctx,{outer,inner,orbit,spin,ring,outerTeeth,innerTeeth,penAngle,penRadius,fast})=>{
    const c=ctx;
    const stroke=(path,color,width)=>{
      c.strokeStyle=color;c.lineWidth=width;c.stroke(path);
    };
    const arc=(r,color,width,from=0,to=TAU)=>{
      c.beginPath();c.arc(0,0,r,from,to);
      c.strokeStyle=color;c.lineWidth=width;c.stroke();
    };
    const disc=(r,color)=>{
      c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,TAU);c.fill();
    };
    c.save();
    c.lineJoin='round';
    c.lineCap='round';
    c.save();
    c.rotate(ring);c.scale(outer,outer);
    const N=outerTeeth, rim=geometry(N,true);
    const edge=1+7.5/N;
    disc(1,'#061e401f');
    const steel=c.createRadialGradient(0,0,1-2/N,0,0,edge);
    steel.addColorStop(0,'#2fdcf8b5');
    steel.addColorStop(.4,'#0c5686bc');
    steel.addColorStop(.54,'#071931d5');
    steel.addColorStop(1,'#0e395bcc');
    c.fillStyle=steel;c.fill(rim.body,'evenodd');
    stroke(rim.body,'#06c7ff21',3.3/N);
    stroke(rim.body,'#56eaffda',.67/N);
    arc(1+2.9/N,'#018bcc',.46/N);
    stroke(rim.ticks,'#53daffac',.59/N);
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      arc(edge,'#12cdff50',2.4/N,a+.09,a+.51);
      arc(edge,'#69faff',.97/N,a+.09,a+.51);
      arc(edge,'#98faff',1.33/N,a+.57,a+.59);
    }
    // A longer, brighter rim segment acts as a rotation marker.
    arc(edge-1.85/N,fast?'#ffcd81':'#c3ffff',1.38/N,-.082,.082);
    c.restore();

    const m=innerTeeth, wheel=geometry(m,false), gap=outer-inner;
    c.translate(gap*cos(orbit),gap*sin(orbit));
    c.rotate(spin);c.scale(inner,inner);
    const alloy=c.createRadialGradient(0,0,.14,0,0,1+2/m);
    alloy.addColorStop(0,'#bb74ffe8');
    alloy.addColorStop(.28,'#432989be');
    alloy.addColorStop(.64,'#7743bfbf');
    alloy.addColorStop(.84,'#39206ded');
    alloy.addColorStop(1,'#c384fff5');
    c.fillStyle=alloy;c.fill(wheel.body,'evenodd');
    stroke(wheel.body,'#9b37ff35',2.6/m);
    stroke(wheel.body,'#e0afff',.82/m);
    stroke(wheel.windows,'#6a36b1',.39/m);
    arc(1-2.63/m,'#cd85ff',.53/m);
    arc(.246,'#ecd2ff',.66/m);
    disc(.20,'#170d3e');
    arc(.105,'#cf88ff',.83/m);
    disc(.043,'#f2dfff');

    c.rotate(penAngle-spin);
    c.beginPath();c.moveTo(.22,0);c.lineTo(penRadius/inner,0);
    c.lineWidth=2.65/m;c.strokeStyle='#251445';c.stroke();
    c.lineWidth=1.05/m;c.strokeStyle=fast?'#ffbb6e':'#f6ceff';c.stroke();
    c.translate(penRadius/inner,0);
    disc(3.43/m,'#160d3b');
    arc(3.43/m,'#edc0ff',.76/m);
    c.restore();
  };
})();
