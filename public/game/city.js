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
  light.addColorStop(1, color.slice(0, 7) + '00');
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

function layer(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function nightSky() {
  const ctx = layer(1280, 600);
  box(ctx, gradient(ctx, 0, 600, '#060e38', '#213779', '#635fc1', '#cb78b6', '#ff9893'), 0, 0, 1280, 600);
  glow(ctx, 362, 224, 390, '#08e7ffbb');
  glow(ctx, 912, 396, 360, '#ff3a8cba');
  for (let star = 0; star < 350; star++) {
    box(ctx, '#defcff88', noise(star) * 1280, noise(star + 9) * 320, 1.5, 1.5);
  }
  for (let cloud = 0; cloud < 250; cloud++) {
    ctx.save();
    ctx.translate(noise(cloud + 17) * 1280, noise(cloud + 45) * 460);
    ctx.scale(1, .06 + noise(cloud) * .14);
    glow(ctx, 0, 0, 35 + noise(cloud + 36) * 184, cloud % 3 ? '#10124826' : '#9aefff28');
    ctx.restore();
  }
  return ctx.canvas;
}

const lights = ['#69faff', '#ff669f', '#ffcb72', '#bbabff'];

function waterfront() {
  const ctx = layer(2880, 520);
  const coast = 240;
  for (let row = 0; row < 3; row++) {
    const wall = ['#48387858', '#36297599', '#161847'][row];
    for (let left = 0; left < ctx.canvas.width;) {
      const seed = left + row * 37;
      const span = 12 + Math.floor(noise(seed) * 21) + row * 5;
      const rise = Math.floor(23 + noise(seed + 13) * (157 - row * 37 + 26 * Math.cos(left / 84)));
      const roof = coast - rise;
      const tint = lights[seed % 4];
      box(ctx, wall, left, roof, span, rise);
      box(ctx, wall, left + span * .2, roof - 5, span * .54, 5);
      box(ctx, '#090f393d', left, roof, span * .3, rise);
      box(ctx, tint + '88', left, roof, span, 1);
      if (rise > 85) {
        line(ctx, wall, 1, left + 9, roof, left + 9, roof - 17);
        glow(ctx, left + 9, roof - 17, 11, '#ff327da8');
        disc(ctx, '#ffc3c4', left + 9, roof - 17, 1.3);
      }
      for (let level = roof + 4; level < coast; level += 4) {
        const lit = noise(seed + level * 7);
        for (let pane = 3; pane < span - 2; pane += 4) {
          if (noise(level * 87 + pane + seed) < lit * .66) {
            box(ctx, tint + ['42', '77', 'db'][row], left + pane, level, 2, 1);
          }
        }
      }
      left += span - 1;
    }
  }
  for (let lamp = 0; lamp < ctx.canvas.width; lamp += 9) {
    const tint = lights[Math.floor(noise(lamp) * 3)];
    glow(ctx, lamp, coast - 4, 12, tint + 'ac');
    disc(ctx, '#fffbe0', lamp, coast - 4, 1.5);
  }
  box(ctx, gradient(ctx, coast, 520, '#42336f', '#142454', '#090e2b'), 0, coast, 2880, 280);
  ctx.globalAlpha = .65;
  for (let depth = 0; depth < 280; depth++) {
    const offset = Math.round((noise(depth) - .5) * (5 + depth * .21));
    ctx.drawImage(ctx.canvas, 0, coast - 1 - Math.floor(depth * .46), 2880, 1, offset, coast + depth, 2880, 1);
  }
  ctx.globalAlpha = 1;
  for (let wave = 0; wave < 15500; wave++) {
    const depth = noise(wave) * 280;
    const left = noise(wave + 97) * 2880;
    const tint = lights[Math.floor(left / 91) % 4];
    box(ctx, wave % 3 ? '#080f364d' : tint + '55', left, coast + depth, 2 + noise(wave + 28) * (6 + depth * .09), 1);
  }
  return ctx.canvas;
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

function tug(ctx, time) {
  ctx.translate(0, Math.sin(time * 1.7) * 1.2);
  for (let trail = 0; trail < 10; trail++) {
    box(ctx, '#81eaff80', -42 - noise(trail) * 38, trail * .65, 32 + Math.sin(time * 3 + trail) * 11, 1);
  }
  shape(ctx, '#090e29', -29, -8, 31, -8, 22, 1, -23, 1);
  box(ctx, '#ff567c', -24, -2, 48, 2);
  box(ctx, '#b5d4fc', -19, -18, 16, 10);
  for (let pane = -18; pane < -4; pane += 4) box(ctx, steel, pane, -16, 3, 4);
  box(ctx, steel, -14, -29, 1, 12);
  glow(ctx, -14, -29, 9, '#ff3379');
  disc(ctx, '#fff', -14, -29, 1.4);
  box(ctx, '#fc4886', 0, -13, 10, 5);
  box(ctx, '#46daff', 11, -13, 10, 5);
  glow(ctx, 24, -9, 10, gold);
  disc(ctx, '#fff', 24, -9, 2);
}

let sky, harbor;

export function drawCity(ctx, width, height, ground, camera, time) {
  sky ??= nightSky();
  harbor ??= waterfront();
  const coast = ground * .88;
  const moon = width * .26 - camera * .022;
  const altitude = coast * .34;
  const radius = Math.min(width * .118, coast * .21);
  ctx.drawImage(sky, camera * .035, 0, 1100, 600, 0, 0, width, coast + 1);
  glow(ctx, moon, altitude, radius * 2, '#acfaffaf');
  disc(ctx, gradient(ctx, altitude - radius, altitude + radius, '#f4fcff', '#c3e6ff', '#9fb6ff'), moon, altitude, radius);
  const rise = Math.min(270, coast * .59);
  const offset = 40 + camera * .38;
  ctx.drawImage(harbor, offset, 0, width, 240, 0, coast - rise, width, rise + .5);
  ctx.drawImage(harbor, offset, 240, width, 280, 0, coast, width, height - coast);
  for (const [position, draw] of landmarks) {
    const left = position - camera * .68;
    if (left < -200 || left > width + 200) continue;
    ctx.save();
    ctx.translate(left, coast + 6);
    ctx.scale(.58, .58);
    draw(ctx, time);
    ctx.restore();
  }
  for (let wave = 0; wave < 125; wave++) {
    const depth = noise(wave) * (height - coast);
    const left = (noise(wave + 78) * 1450 + 4350 - camera * .72) % 1450;
    box(ctx, '#affbff77', left + Math.sin(time * 2 + wave) * 7, coast + depth, 4 + depth * .056, 1);
  }
  box(ctx, gradient(ctx, ground - 8, ground + 12, '#7870ad', '#25234c', '#080f29'), 0, ground - 8, width, 20);
  box(ctx, '#a8e9ff', 0, ground + 1, width, 1);
  for (let pier = -(camera % 60); pier < width; pier += 60) {
    box(ctx, '#111537', pier, ground + 2, 8, 12);
    const tint = Math.round((pier + camera) / 60) % 2 ? '#63f6ff' : '#ff9b71';
    glow(ctx, pier + 28, ground + 6, 14, tint + '99');
    box(ctx, '#fffbd8', pier + 25, ground + 5, 6, 2);
    for (let ripple = 0; ripple < 12; ripple++) {
      const drift = Math.sin(time * 2 + ripple * 7) * ripple;
      box(ctx, tint + '7c', pier + 24 + drift, ground + 13 + ripple * 3, 4 + ripple, 1);
    }
  }
  for (let left = 82 - camera % 520; left < width + 80; left += 520) {
    ctx.save();
    ctx.translate(left, ground + 40);
    tug(ctx, time);
    ctx.restore();
  }
}

function buildTower(index) {
  const ctx = layer(192, 456);
  ctx.scale(2, 2);
  ctx.translate(48, 228);
  const floors = 9 + index * 5 % 7;
  const roof = -floors * 11 - 23;
  const accent = lights[index % 4];
  const glass = gradient(ctx, roof, 0, '#5776c6', '#253374', '#16183d');
  box(ctx, '#090d2a', -41, roof, 82, -roof);
  box(ctx, glass, -38, roof + 3, 51, -roof - 4);
  box(ctx, '#212150', 16, roof + 3, 22, -roof - 4);
  box(ctx, '#101432', -30, roof - 8, 57, 8);
  box(ctx, accent, -29, roof - 7, 39, 2);
  box(ctx, steel, 11, roof - 27, 2, 21);
  glow(ctx, 12, roof - 27, 11, '#ff2177');
  disc(ctx, '#fff3cb', 12, roof - 27, 2);
  for (let floor = 0; floor < floors; floor++) {
    const level = roof + 5 + floor * 11;
    box(ctx, '#0b1033', -37, level, 74, 9);
    for (let column = 0; column < 10; column++) {
      const light = noise(index * 163 + floor * 10 + column);
      const tint = light > .72 ? '#ffdf96' : light > .49 ? accent : column < 7 ? '#394880' : '#262755';
      const left = -35 + column * 7 + (column >= 7 ? 4 : 0);
      box(ctx, tint, left, level + 1, 5, 6);
      box(ctx, '#ffffff66', left, level + 1, 5, 1);
    }
  }
  shape(ctx, '#b0ebff30', -36, roof + 3, 12, roof + 3, -36, roof + 85);
  for (const edge of [-39, 13, 37]) box(ctx, accent, edge, roof + 2, 2, -roof - 18);
  box(ctx, accent, -39, roof + 1, 78, 2);
  box(ctx, '#101433', -40, -18, 80, 18);
  box(ctx, accent, -38, -18, 53, 3);
  for (let door = -34; door <= 28; door += 10) box(ctx, door < 10 ? gold : glass, door, -12, 8, 12);
  return ctx.canvas;
}

const towers = [];

export function drawTower(ctx, index) {
  towers[index] ??= buildTower(index);
  ctx.drawImage(towers[index], -48, -228, 96, 228);
}
