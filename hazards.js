(() => {
  'use strict';
  const {PI, sin, cos} = Math, TAU = 2 * PI;

  function stroke(c, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  // The straight sides of a laser and the tips of the mine share the same
  // unit collision radius. Only the glow and sparks extend outside it.
  function capsule(c, h, r) {
    c.beginPath();
    c.arc(0, -h, r, PI, TAU);
    c.arc(0, h, r, 0, PI);
    c.closePath();
  }

  function bloom(c, strength) {
    const r = 1.8 + strength;
    const g = c.createRadialGradient(0, 0, .35, 0, 0, r);
    g.addColorStop(0, '#ff142bfa');
    g.addColorStop(.38, '#ff142d63');
    g.addColorStop(1, '#f7003700');
    c.fillStyle = g;
    c.fillRect(-r, -r, 2*r, 2*r);
  }

  function mine(c, t, strength) {
    bloom(c, strength);
    c.save();
    c.rotate(t * .75);
    for (let i = 0; i < 8; i++) {
      c.rotate(PI / 4);
      c.beginPath();
      c.moveTo(.55, -.17);
      c.lineTo(.98, 0);
      c.lineTo(.55, .17);
      c.fillStyle = '#ff2743';
      c.fill();
      stroke(c, '#ff9586', .055);
      c.beginPath();
      c.arc(0, 0, .79, .25, .54);
      stroke(c, '#ff304b', .075);
    }
    c.restore();
    capsule(c, 0, .61);
    c.fillStyle = '#46051b';
    c.fill();
    stroke(c, '#ff173b', .19);
    stroke(c, '#ffbeb0', .055);
    c.beginPath();
    c.moveTo(-.25, -.25); c.lineTo(.25, .25);
    c.moveTo(-.25, .25); c.lineTo(.25, -.25);
    stroke(c, '#ff1139', .34);
    stroke(c, '#fff5ee', .16);
  }

  function laser(c, h, t, strength) {
    capsule(c, h, 1);
    c.fillStyle = '#720321c9';
    c.fill();
    stroke(c, '#ff16402e', 1.2 + strength);
    stroke(c, '#ff3056', .1);
    c.beginPath();
    c.moveTo(0, -h); c.lineTo(0, h);
    stroke(c, '#ff072e89', 1.46);
    stroke(c, '#ff345a', .73);
    stroke(c, '#ffefdf', .22);
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(0, sign * h);
      bloom(c, strength);
      capsule(c, 0, .86);
      c.fillStyle = '#520327';
      c.fill();
      stroke(c, '#ff837c', .14);
      capsule(c, 0, .43);
      c.fillStyle = '#fff4df';
      c.fill();
      stroke(c, '#ff2747', .19);
      c.restore();
      c.beginPath();
      c.moveTo(sign * .68, -.42 + (h-1)*sin(4*t));
      c.lineTo(sign * .68, .42 + (h-1)*sin(4*t));
      stroke(c, '#ffc9ae', .12);
    }
  }

  window.paintHazard = (c, {x, y, radius, half = 0, warning}, time, reduced) => {
    const t = reduced ? 0 : time;
    const h = half / radius;
    const pulse = .5 + .5 * sin(t * 5);
    const strength = warning ? 1 + .6 * pulse : .24 * pulse;
    c.save();
    c.translate(x, y);
    c.scale(radius, radius);
    c.lineCap = c.lineJoin = 'round';
    if (h > 0) laser(c, h, t, strength);
    else mine(c, t, strength);
    if (warning) {
      capsule(c, h, 1.26 + .16 * pulse);
      stroke(c, '#ff123a6e', .22);
      stroke(c, '#ffb2a1', .063);
    }
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + t * .32;
      const r = 1.09 + .65 * ((i * .68 + t * .87) % 1);
      const dx = cos(a), dy = sin(a), offset = dy >= 0 ? h : -h;
      c.moveTo(r*dx, r*dy + offset);
      c.lineTo((r+.11)*dx, (r+.11)*dy + offset);
    }
    stroke(c, '#ff6966b8', .052);
    c.restore();
  };
})();
