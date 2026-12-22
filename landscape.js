(() => {
  const tau = 2 * Math.PI;
  const hash = (x, y) => {
    let v = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const u = smooth(x - ix), v = smooth(y - iy);
    return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), u),
      lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
  }

  function surface(w, h, dpr = 1) {
    const layer = document.createElement('canvas');
    layer.width = Math.ceil(w * dpr);
    layer.height = Math.ceil(h * dpr);
    const c = layer.getContext('2d');
    c.scale(layer.width / w, layer.height / h);
    return c;
  }

  function glow(c, x, y, rx, ry, color, alpha) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, 'rgba(' + color + ',' + alpha + ')');
    gradient.addColorStop(1, 'rgba(' + color + ',0)');
    c.fillStyle = gradient;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }

  function sky(w, h, horizon) {
    const c = surface(w, h);
    const nebula = surface(Math.ceil(w / 3), Math.ceil(horizon / 3));
    const {width, height} = nebula.canvas;
    const pixels = nebula.createImageData(width, height);
    for (let j = 0, k = 0; j < height; j++) {
      for (let i = 0; i < width; i++, k += 4) {
        const x = i / width - .5, y = j / height;
        const u = x * 5 + 13, v = y * 4 + x * 3;
        let f = 0;
        for (let q = 1; q <= 32; q *= 2) f += noise(u * q, v * q) / q;
        const haze = Math.max(0, f - .6) ** 2 * Math.abs(x) * 2;
        const sunrise = y ** 7;
        pixels.data[k] = 3 + haze * (11 + 16 * x) + sunrise * (17 + 27 * x);
        pixels.data[k + 1] = 6 + haze * (8 - 7 * x) + sunrise * (19 - 27 * x);
        pixels.data[k + 2] = 19 + haze * 31 + sunrise * 58;
        pixels.data[k + 3] = 255;
      }
    }
    nebula.putImageData(pixels, 0, 0);
    c.drawImage(nebula.canvas, 0, 0, w, horizon + 1);
    const ground = c.createLinearGradient(0, horizon, 0, h);
    ground.addColorStop(0, '#101f54');
    ground.addColorStop(.18, '#091132');
    ground.addColorStop(1, '#040719');
    c.fillStyle = ground;
    c.fillRect(0, horizon, w, h - horizon);
    glow(c, 0, horizon, w, h * .11, '3,150,255', .32);
    glow(c, w, horizon, w, h * .11, '114,48,255', .35);
    return c.canvas;
  }

  function stars(w, horizon, dpr) {
    const c = surface(w, horizon, dpr);
    for (let i = 0; i < w * horizon / 950; i++) {
      const px = hash(i, 2) * w, y = hash(i, 3) * horizon;
      const brightness = hash(i, 4) ** 5;
      const size = .55 + brightness * 1.05;
      c.fillStyle = 'rgba(165,211,255,' + (.19 + brightness * .67) + ')';
      for (const x of [px, px - w, px + w]) {
        if (x < -9 || x > w + 9) continue;
        c.fillRect(x, y, size, size);
        if (brightness > .9) {
          glow(c, x + size / 2, y + size / 2, 7, 7, '70,154,255', .27);
          glow(c, x + size / 2, y + size / 2, 5, .65, '115,209,255', .5);
        }
      }
    }
    return c.canvas;
  }

  // Wrap the height field on a cylinder, so ridges and wire edges meet
  // at the tile boundary. Rasterise the strips back to front only on resize.
  function mountains(w, h, horizon, dpr) {
    const c = surface(w, h * .45, dpr);
    c.translate(0, -horizon + h * .35);
    const neon = c.createLinearGradient(0, 0, w, 0);
    neon.addColorStop(0, '#365dff');
    neon.addColorStop(.2, '#1b99ff');
    neon.addColorStop(.55, '#365dff');
    neon.addColorStop(.8, '#9051ff');
    neon.addColorStop(1, '#365dff');
    const steps = Math.max(32, Math.ceil(w / 23));
    const relief = Math.min(1, .34 + w / h * .46);
    c.lineWidth = .85;
    c.strokeStyle = neon;
    c.fillStyle = '#060b23';
    let prev;
    for (let i = 0; i <= 43; i++) {
      const z = i / 43, row = [];
      for (let j = -1; j <= steps + 1; j++) {
        const u = j / steps, a = tau * u;
        const x = Math.cos(a), y = Math.sin(a);
        const ridge = .35 + .65 * Math.cos(a / 2) ** 2;
        const height = (.22 + .18 * Math.sin(2 * a + z * 3) ** 2 +
          .48 * noise(4 * x + z * 3, 5 * y) + .17 * noise(15 * x, 12 * y + z * 9));
        const shape = Math.sin(Math.PI * z) ** 2 * ridge * height;
        row.push([(u + y * z * .062) * w, horizon + h * (.09 * z - shape * .31 * relief)]);
      }
      if (prev) {
        c.beginPath();
        for (const [x, y] of prev) c.lineTo(x, y);
        for (let j = row.length - 1; j >= 0; j--) c.lineTo(...row[j]);
        c.closePath();
        c.fill();
        c.globalAlpha = .15 + .27 * z;
        c.beginPath();
        for (const [x, y] of prev) c.lineTo(x, y);
        for (let j = 0; j < row.length; j++) {
          c.moveTo(...prev[j]);
          c.lineTo(...row[j]);
        }
        c.stroke();
        c.globalAlpha = 1;
      }
      prev = row;
    }
    return c.canvas;
  }

  function scene(ctx, w, h, dpr) {
    const horizon = h * .72;
    const base = sky(w, h, horizon);
    function tile(canvas, top, height) {
      const pattern = ctx.createPattern(canvas, 'repeat-x');
      return offset => {
        const dx = offset % w;
        ctx.save();
        ctx.translate(-dx, top);
        ctx.scale(w / canvas.width, height / canvas.height);
        ctx.fillStyle = pattern;
        ctx.fillRect(dx * canvas.width / w, 0, canvas.width, canvas.height);
        ctx.restore();
      };
    }
    const skyLights = tile(stars(w, horizon, dpr), 0, horizon);
    const peaks = tile(mountains(w, h, horizon, dpr), horizon - h * .35, h * .45);
    const mask = ctx.createLinearGradient(0, 0, 0, h);
    mask.addColorStop(0, '#02051008');
    mask.addColorStop(.55, '#02051046');
    mask.addColorStop(.73, '#0205104d');
    mask.addColorStop(1, '#02051050');
    const grid = ctx.createLinearGradient(0, 0, w, 0);
    grid.addColorStop(0, '#158fff');
    grid.addColorStop(.5, '#365dff');
    grid.addColorStop(1, '#9051ff');
    const spacing = Math.max(55, Math.min(150, w * .1));
    const count = Math.ceil(w / spacing * 1.6);
    const floor = new Path2D();
    for (let i = 0; i < 10; i++) {
      const y = horizon + (h - horizon) / (1 + i * .23);
      floor.moveTo(0, y);
      floor.lineTo(w, y);
    }
    return scroll => {
      ctx.save();
      ctx.drawImage(base, 0, 0, w, h);
      skyLights(scroll * .075);
      peaks(scroll * .34);
      // Sideways motion changes the phase of each projected line equally.
      const shift = scroll % spacing;
      ctx.strokeStyle = grid;
      ctx.globalAlpha = .42;
      ctx.lineWidth = .9;
      ctx.stroke(floor);
      ctx.beginPath();
      for (let i = -count; i <= count + 1; i++) {
        const x = spacing * i - shift;
        ctx.moveTo(w / 2 + x * .32, horizon + .32 * (h - horizon));
        ctx.lineTo(w / 2 + x, h);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    };
  }

  let cache;
  window.paintLandscape = (ctx, w, h, scroll = 0) => {
    if (!w || !h) return;
    if (!cache || cache.ctx !== ctx || cache.w !== w || cache.h !== h || cache.width !== ctx.canvas.width) {
      const dpr = Math.min(2, 2200 / w, ctx.canvas.width / w);
      cache = {ctx, w, h, width: ctx.canvas.width, draw: scene(ctx, w, h, dpr)};
    }
    cache.draw(scroll);
  };
})();
