const flare = new Path2D('M-1 0 L-.18 -.18 0 -1.4 .18 -.18 1 0 .18 .18 0 1.4 -.18 .18Z');

function spark(ctx, left, top, size) {
  ctx.save();
  ctx.translate(left, top);
  ctx.scale(size, size);
  ctx.fillStyle = 'white';
  ctx.fill(flare);
  ctx.restore();
}

function stroke(ctx, path, layers) {
  for (const [width, color] of layers) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke(path);
  }
}

function crystals(ctx, age) {
  const growth = Math.min(1, (age - .2) * 4);
  ctx.save();
  ctx.scale(growth, growth);
  for (let index = 0; index < 13; index++) {
    ctx.save();
    ctx.rotate(index * 2.4);
    ctx.scale(12 + index % 4 * 3, 55 + index * 4);
    for (const [color, shape] of [
      ['#99ffffec', 'M0 0 L-1 -.67 0 -1 1 -.72Z'],
      ['#ffffffaa', 'M-1 -.67 L0 -1 -.3 -.51Z'],
      ['#219cffa6', 'M0 0 L-1 -.67 -.3 -.51 1 -.72Z'],
      ['#564be999', 'M0 0 L-.3 -.51 1 -.72Z'],
    ]) {
      ctx.fillStyle = color;
      ctx.fill(new Path2D(shape));
    }
    ctx.restore();
  }
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 72);
  light.addColorStop(0, 'white');
  light.addColorStop(1, '#00ffff00');
  ctx.fillStyle = light;
  ctx.fillRect(-72, -72, 144, 144);
  spark(ctx, 0, 0, 32 + Math.sin(age * 18) * 6);
  for (let index = 0; index < 20; index++) {
    ctx.rotate(2.4);
    spark(ctx, 45 + (index * 31 + age * 65) % 78, 0, 1 + index % 4);
  }
  ctx.restore();
}

export function advanceBlast(owner, seconds, impact) {
  const blast = owner.blast;
  if (!blast) return;
  blast.age += seconds;
  if (!blast.hit && blast.age >= 1) {
    blast.hit = true;
    impact(blast);
  }
  if (blast.age >= 1.45) owner.blast = null;
}

export function drawBlast(ctx, { age, distance }, mouth) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1.45 - age) * 3);
  ctx.lineJoin = ctx.lineCap = 'round';
  const origin = ctx.getTransform().inverse().transformPoint(mouth);
  const dx = distance - origin.x;
  const dy = -95 - origin.y;
  ctx.translate(origin.x, origin.y);
  ctx.rotate(Math.atan2(dy, dx));
  const length = Math.hypot(dx, dy) * Math.min(1, age * 5);
  const bolts = new Path2D();
  for (const sign of [-1, 1]) {
    bolts.moveTo(0, 0);
    for (let offset = 34; offset < length - 12; offset += 39) {
      const peak = sign * (42 + 10 * Math.sin(offset + age * 19));
      bolts.lineTo(offset, peak * .66);
      bolts.lineTo(offset - 11, peak);
      bolts.lineTo(offset + 12, peak * 1.42);
      bolts.lineTo(offset + 7, peak * 1.36);
      bolts.moveTo(offset - 11, peak);
    }
    bolts.lineTo(length, 0);
  }
  stroke(ctx, bolts, [[7, '#7400ff8a'], [4, '#cf36ff'], [1.5, 'white']]);
  const laser = new Path2D();
  laser.moveTo(0, 0);
  laser.lineTo(length, 0);
  const phase = age * 5;
  const span = Math.max(1, length / 4);
  for (const front of [false, true]) {
    if (front) stroke(ctx, laser, [[32, '#901aff66'], [19, '#8111ff'], [12, '#ee88ff'], [6, 'white']]);
    for (const sign of [-1, 1]) {
      const ribbon = new Path2D();
      let drawing = false;
      for (let offset = 0; offset <= length; offset += 2) {
        const angle = offset / span * Math.PI - phase;
        const height = sign * Math.sin(angle) * Math.min(29, offset * .52, (length - offset) * .65);
        if (drawing) ribbon.lineTo(offset, height);
        drawing = (sign * Math.cos(angle) > 0) === front;
        if (drawing) ribbon.moveTo(offset, height);
      }
      stroke(ctx, ribbon, [[17, sign > 0 ? '#8600fb' : '#126df7'],
        [12, sign > 0 ? '#fa54ff' : '#0eeaff'], [5, sign > 0 ? '#ffdaff' : '#eaffff']]);
    }
  }
  spark(ctx, 0, 0, 14);
  ctx.translate(length, 0);
  if (age > .2) crystals(ctx, age);
  ctx.restore();
}
