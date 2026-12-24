const circle = Math.PI * 2;
const steel = '#413758';
const gold = '#ffce84';

function noise(seed) {
  const value = Math.sin(91.73 * seed + 42) * 43758.5453;
  return value - Math.floor(value);
}

function gradient(ctx, top, bottom, ...colors) {
  const paint = ctx.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, index) => paint.addColorStop(index / (colors.length - 1), color));
  return paint;
}

function box(ctx, paint, left, top, width, height) {
  ctx.fillStyle = paint;
  ctx.fillRect(left, top, width, height);
}

function disc(ctx, paint, left, top, radius) {
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.arc(left, top, radius, 0, circle);
  ctx.fill();
}

function glow(ctx, left, top, radius, color) {
  const light = ctx.createRadialGradient(left, top, 0, left, top, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, '#ff803000');
  box(ctx, light, left - radius, top - radius, radius * 2, radius * 2);
}

function shape(ctx, paint, ...points) {
  ctx.fillStyle = paint;
  ctx.beginPath();
  for (let index = 0; index < points.length; index += 2) ctx.lineTo(points[index], points[index + 1]);
  ctx.fill();
}

function line(ctx, color, thickness, start, top, end, bottom) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(start, top);
  ctx.lineTo(end, bottom);
  ctx.stroke();
}

function sky(ctx, width, horizon, sun, camera, time) {
  box(ctx, gradient(ctx, 0, horizon, '#282665', '#9153a1', '#ed7790', '#ff995f', '#ffe79c'), 0, 0, width, horizon + 1);
  const altitude = horizon * 0.58;
  const radius = Math.min(width * 0.13, horizon * 0.23);
  glow(ctx, sun, altitude, radius * 3.5, '#ffec7ce6');
  disc(ctx, gradient(ctx, altitude - radius, altitude + radius, '#ffffe6', '#fff9ab', '#ffb763'), sun, altitude, radius);
  for (let index = 0; index < 32; index++) {
    const left = (noise(index) * 1600 + 1600 - camera * 0.065 + time * 2) % 1600 - 400;
    const top = (0.09 + noise(index + 32) * 0.7) * horizon;
    const span = 60 + noise(index + 64) * 300;
    const depth = span * noise(index + 96) * 0.075;
    ctx.save();
    ctx.translate(left, top);
    shape(ctx, '#97408746', 0, 0, span * 0.38, -depth, span * 0.5, -depth * 0.6, span * 0.67, -depth * 0.74, span, 0, span * 0.3, 3);
    shape(ctx, '#ffca9277', 0, 0, span, 0, span * 0.3, 3);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let peak = -1; peak <= 32; peak++) {
    const world = peak + Math.floor(camera * 0.13 / 40);
    ctx.lineTo(world * 40 - camera * 0.13, horizon * (0.79 + Math.sin(world * 0.56) * 0.09 - noise(world) * 0.1));
  }
  ctx.lineTo(width, horizon);
  ctx.fillStyle = '#9e528370';
  ctx.fill();
}

let skyline;

function buildSkyline() {
  const layer = document.createElement('canvas');
  layer.width = 2560;
  layer.height = 260;
  const ctx = layer.getContext('2d');
  ctx.translate(0, layer.height);
  for (const distant of [true, false]) {
    const wall = distant ? '#ae5c80' : gradient(ctx, -190, 0, '#5e4279', '#7d487e', '#483965');
    for (let left = 0; left < layer.width;) {
      const span = Math.floor(16 + noise(left + 10) * 44);
      const cluster = 0.55 + 0.45 * Math.cos(left / 105);
      const rise = Math.floor(22 + noise(left + (distant ? 40 : 80)) * (52 + cluster * 125));
      box(ctx, wall, left, -rise, span, rise);
      box(ctx, wall, left + 4, -rise - 7, span / 2, 8);
      if (rise > 112) {
        box(ctx, wall, left + 9, -rise - 36, 2, 32);
        disc(ctx, gold, left + 10, -rise - 36, 1.8);
      }
      box(ctx, '#ffae7952', left, -rise, span * 0.19, rise);
      if (!distant) {
        for (let floor = 6; floor < rise - 3; floor += 7) {
          for (let column = 3; column < span - 4; column += 7) {
            if (noise(left * 5 + floor * 23 + column) > 0.56) box(ctx, '#ffc5889c', left + column, -floor, 4, 2);
          }
        }
      }
      left += span - 2;
    }
  }
  return layer;
}

function bridge(ctx) {
  for (const pier of [-142, 142]) {
    box(ctx, steel, pier - 12, -12, 24, 12);
    for (const offset of [-8, 4]) box(ctx, steel, pier + offset, -182, 5, 178);
    for (let level = -175; level < -60; level += 25) box(ctx, steel, pier - 8, level, 16, 5);
    box(ctx, '#dc796d', pier - 8, -182, 2, 178);
    disc(ctx, gold, pier, -184, 3);
  }
  for (let post = -284; post < 284; post += 142) {
    const direction = Math.abs(post) === 142 ? -1 : 1;
    const start = direction > 0 ? post : post + 142;
    for (let step = 0; step < 14; step++) {
      const left = start + direction * step * 142 / 14;
      const top = -72 - step * step / 2;
      line(ctx, steel, 1.4, left, top, left, -51);
      line(ctx, steel, 3, left, top, left + direction * 142 / 14, top - step - 0.5);
      disc(ctx, gold, left, -56, 1.6);
    }
  }
  box(ctx, steel, -285, -53, 570, 9);
  box(ctx, gold, -285, -53, 570, 2);
  for (const end of [-267, 267]) box(ctx, steel, end, -45, 8, 45);
}

function wheel(ctx, time) {
  ctx.translate(0, -111);
  for (const side of [-44, 44]) line(ctx, steel, 9, side, 111, 0, 0);
  for (const radius of [77, 87]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, circle);
    ctx.strokeStyle = radius === 87 ? gold : steel;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  for (let cabin = 0; cabin < 18; cabin++) {
    const angle = cabin * circle / 18 + time * 0.09;
    const left = Math.cos(angle) * 87;
    const top = Math.sin(angle) * 87;
    line(ctx, steel, 2, 0, 0, left, top);
    disc(ctx, steel, left, top, 7);
    box(ctx, cabin % 2 ? gold : '#ff8ea8', left - 4, top - 3, 8, 5);
  }
  disc(ctx, steel, 0, 0, 14);
  disc(ctx, gold, 0, 0, 8);
}

function needle(ctx) {
  shape(ctx, steel, -38, 0, -8, -110, -3, -265, 3, -265, 8, -110, 38, 0);
  shape(ctx, '#fc8776', -33, 0, -4, -156, -13, 0);
  for (const level of [-180, -210]) {
    shape(ctx, steel, -32, level, 32, level, 14, level + 19, -14, level + 19);
    box(ctx, gold, -25, level + 4, 50, 4);
    box(ctx, '#f49999', -13, level - 5, 26, 5);
  }
  glow(ctx, 0, -266, 19, '#ff542f');
  disc(ctx, '#fff3cc', 0, -266, 3);
}

function lighthouse(ctx, time) {
  const reach = Math.cos(time * 0.65) * 300;
  const beam = ctx.createLinearGradient(0, 0, reach, 0);
  beam.addColorStop(0, '#fffdbcad');
  beam.addColorStop(1, '#fffdbc00');
  shape(ctx, beam, 0, -125, reach, -180, reach, -100);
  shape(ctx, '#ffd1a2', -25, 0, -13, -114, 13, -114, 25, 0);
  for (let level = 0; level < 3; level++) {
    const half = 25 - level * 4;
    const top = -level * 38;
    shape(ctx, '#bc465f', -half, top, half, top, half - 2, top - 19, 2 - half, top - 19);
    box(ctx, steel, -3, top - 31, 6, 9);
  }
  shape(ctx, '#49385c66', 6, -114, 13, -114, 25, 0, 12, 0);
  box(ctx, steel, -22, -116, 44, 6);
  box(ctx, steel, -13, -136, 26, 20);
  shape(ctx, steel, -19, -136, 0, -151, 19, -136);
  glow(ctx, 0, -126, 50, '#ffb42f');
  box(ctx, '#ffffcb', -9, -133, 18, 14);
  shape(ctx, steel, -96, 0, -32, -10, 38, -9, 82, 0);
}

const landmarks = [[211, needle], [755, bridge], [1240, wheel], [1680, lighthouse], [2160, needle], [2610, bridge], [3030, wheel], [3480, lighthouse]];

function harbor(ctx, width, horizon, shore, sun, camera, time) {
  const depth = shore - horizon;
  box(ctx, gradient(ctx, horizon, shore, '#f59281', '#91649a', '#354678'), 0, horizon, width, depth);
  for (let ripple = 0; ripple < 90; ripple++) {
    const distance = noise(ripple);
    const offset = Math.sin(time * 2 + ripple) * 6;
    const left = (noise(ripple + 101) * 1300 + 2600 - camera * 0.45) % 1300 - 80;
    box(ctx, '#ffd6b85c', left + offset, horizon + depth * distance, 10 + distance * 53, 1.5);
    box(ctx, '#fff3a9aa', sun + offset + (noise(ripple + 200) - 0.65) * 120, horizon + depth * distance, 8 + distance * 29, 2);
  }
  for (const [position, draw] of landmarks) {
    const left = position - camera * 0.68;
    if (left < -320 || left > width + 320) continue;
    ctx.save();
    ctx.translate(left, horizon + depth * 0.4);
    draw(ctx, time);
    ctx.restore();
  }
}

function street(ctx, width, height, ground, camera) {
  const bottom = height - ground;
  ctx.translate(0, ground);
  box(ctx, gradient(ctx, -25, bottom, '#846088', '#45375f', '#252744', '#121932'), 0, -25, width, bottom + 25);
  box(ctx, '#262540', 0, -36, width, 12);
  box(ctx, gold, 0, -36, width, 2);
  box(ctx, '#ffa488', 0, 4, width, 3);
  box(ctx, '#e5a27d80', 0, bottom * 0.67, width, 4);
  box(ctx, '#e5a27d80', 0, bottom * 0.71, width, 3);
  for (let left = -(camera % 180); left < width + 180; left += 180) {
    box(ctx, '#ffdfac99', left, bottom * 0.31, 93, 6);
    line(ctx, steel, 2, left, -24, left - 17, 4);
    box(ctx, '#25213d', left - 3, -107, 6, 74);
    box(ctx, '#25213d', left - 6, -55, 12, 21);
    shape(ctx, '#25213d', left - 3, -95, left - 3, -107, left + 18, -118, left + 43, -118, left + 46, -112, left + 17, -112);
    shape(ctx, gradient(ctx, -112, 0, '#ffcb7566', '#ff995500'), left + 18, -112, left + 43, -112, left + 99, 0, left - 41, 0);
    glow(ctx, left + 31, -111, 48, '#ffb341');
    box(ctx, '#ffffd4', left + 18, -114, 26, 4);
    ctx.save();
    ctx.translate(left + 31, -10);
    ctx.scale(1, 0.3);
    glow(ctx, 0, 0, 85, '#ffb860a6');
    ctx.restore();
    for (let streak = 0; streak < 24; streak++) {
      box(ctx, '#ffaf7f26', left + 15 + noise(streak) * 27, noise(streak + 29) * bottom, noise(streak + 58) * 39, 2);
    }
  }
}

export function drawCity(ctx, width, height, ground, camera, time) {
  ctx.save();
  const horizon = ground * 0.76;
  const sun = width * 0.74 - camera * 0.055;
  sky(ctx, width, horizon, sun, camera, time);
  skyline ??= buildSkyline();
  const rise = Math.min(300, horizon * 0.57);
  ctx.drawImage(skyline, camera * 0.34, 0, width, skyline.height, 0, horizon - rise, width, rise);
  glow(ctx, sun, horizon - 48, 195, '#ff9b548c');
  harbor(ctx, width, horizon, ground - 25, sun, camera, time);
  street(ctx, width, height, ground, camera);
  ctx.restore();
}

export function drawTower(ctx, index) {
  ctx.save();
  const floors = 9 + index * 5 % 7;
  const roof = -floors * 11 - 23;
  const accent = ['#6cf5fd', '#ff817d', '#ffce63', '#bf9eff'][index % 4];
  const glass = gradient(ctx, roof, 0, '#a18bbd', '#476392', '#233359');
  box(ctx, '#151931', -41, roof, 82, -roof);
  box(ctx, glass, -38, roof + 3, 54, -roof - 5);
  box(ctx, '#372c52', 18, roof + 3, 20, -roof - 5);
  box(ctx, '#ffbb86', -40, roof, 3, -roof);
  box(ctx, '#242341', -29, roof - 8, 32, 8);
  box(ctx, accent, -29, roof - 8, 32, 2);
  box(ctx, steel, 21, roof - 10, 3, 10);
  disc(ctx, '#ff7754', 22.5, roof - 10, 2);
  for (let floor = 0; floor < floors; floor++) {
    const level = roof + 5 + floor * 11;
    box(ctx, '#151931', -37, level, 75, 9);
    for (let column = 0; column < 7; column++) {
      const light = noise(index * 113 + floor * 7 + column);
      const tint = light > 0.8 ? '#ffefb0' : light > 0.58 ? accent : column < 5 ? '#506295' : '#36365c';
      box(ctx, tint, -35 + column * 10 + (column >= 5 ? 5 : 0), level + 1, 7, 6);
    }
  }
  shape(ctx, '#ffffff23', -36, roof + 3, 12, roof + 3, -36, roof + 67);
  box(ctx, accent, 14, roof + 3, 2, -roof - 19);
  box(ctx, accent, -40, roof + 1, 79, 2);
  box(ctx, '#171a33', -40, -18, 80, 18);
  box(ctx, accent, -38, -18, 55, 3);
  for (let door = -32; door <= 28; door += 12) box(ctx, door < 10 ? '#ffc07d' : glass, door, -12, 9, 12);
  ctx.restore();
}
