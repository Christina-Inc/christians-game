export const palettes = {
  lava: ["#201933", "#484057", "#a99ab0", "#ff4714", "#ffda56"],
  ice: ["#23376a", "#91b5ee", "#edfaff", "#59eaff", "#ffffff"],
  space: ["#180d4a", "#51339d", "#ab95ff", "#ee45ff", "#9affff"],
  robot: ["#1c3047", "#637e99", "#eefaff", "#008eff", "#7affff"],
  classic: ["#113137", "#307459", "#9aca78", "#9ed63f", "#fff584"],
  dragon: ["#1c1927", "#81552e", "#ffd679", "#ffb516", "#fffbc0"],
};

const paths = new Map();
const ink = "#100e20";

export function drawMonster(ctx, {type, color = type, spikes = type === 'ice' ? 'crystal' : 'blade'}, time, stride, attack) {
  const [shade, rock, edge, fire, core] = palettes[color];
  const breath = Math.sin(time * 2.6);
  const swing = Math.sin(stride);
  const bob = breath * 2 - swing * swing * 5;
  const pulse = 0.8 + 0.2 * Math.sin(time * 4) + attack;

  function paint(shape, fill, outline = ink, width = 2) {
    if (!paths.has(shape)) paths.set(shape, new Path2D(shape));
    const path = paths.get(shape);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
  }

  function gradient(top, bottom, light = edge, middle = rock, dark = shade) {
    const ramp = ctx.createLinearGradient(0, top, 0, bottom);
    ramp.addColorStop(0, light);
    ramp.addColorStop(0.34, middle);
    ramp.addColorStop(1, dark);
    return ramp;
  }

  function crack(shape) {
    paint(shape, null, fire + "45", 6 + pulse * 2);
    paint(shape, null, fire, 3.5);
    paint(shape, null, core, pulse);
  }

  function leg(base, direction, far) {
    const step = -direction * Math.cos(stride) * 14;
    const lift = Math.max(0, direction * swing) ** 2 * 15;
    ctx.save();
    ctx.translate(base, bob);
    ctx.transform(1, 0, step / 92, 1 - (lift + bob) / 92, step, -lift - bob);
    paint("M-22-90 Q-37-67-19-49 L-26-29 -22-5 Q-10 3 28-2 Q29-16 11-19 L17-48 Q37-65 25-97Z", far ? shade : gradient(-86, -6));
    if (!far) {
      paint("M-27-104 L-9-120 20-115 33-90 24-66 6-51-19-62-31-80Z", gradient(-119, -56));
      paint("M-27-103 L-9-116 17-112-2-103-19-81Z", edge + "66", null);
      paint("M-21-47 L-3-39 16-45 12-25-8-19-25-28Z", gradient(-48, -22));
      crack("M-28-82 L-10-78-4-68 13-72 24-84 M13-72 L14-62");
      if (type === "robot") {
        paint("M-11-95 L-5-104 7-104 13-95 7-86-5-86Z", shade);
        paint("M-5-95 H7", null, core, 4);
      }
    }
    paint("M-12-2 Q-8-21 4-2Z M1-1 Q7-23 18-1Z M16-2 Q21-23 33-2Z", far ? rock : gradient(-14, 0, "white", edge, rock));
    ctx.restore();
  }

  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  leg(-42, -1, true);
  leg(53, 1, true);
  ctx.translate(0, bob);

  ctx.save();
  ctx.translate(-65, -98);
  ctx.rotate(0.1 * breath + swing * 0.15);
  paint("M12-36 C-54-37-43 51-115 22 Q-79 76-27 34 L18 15Z", gradient(-26, 48), ink, 3);
  crack("M-6-19 L-29-6-30 6-53 21-64 34-89 34");
  ctx.restore();

  if (type === "dragon") {
    for (const far of [true, false]) {
      ctx.save();
      ctx.translate(6, -139);
      ctx.rotate((far ? 0.26 : 0) + breath * 0.06 + attack * 0.2);
      paint("M0 7 L-40-87 Q-111-99-178-23 Q-139-37-129-3 Q-96-27-83 9 Q-53-13-32 29Z", gradient(-88, 20, fire, rock, shade), ink, 4);
      paint("M-129-4 Q-102-58-40-87 Q-73-43-83 8 M-40-87 L-4 0", null, shade, 5);
      paint("M-174-26 Q-113-97-40-87 L-4 0", null, edge, 3);
      ctx.restore();
    }
  }

  const horn = gradient(-36, 5, "#fffbee", core, fire);
  const plates = [[-94,-109,0.5],[-77,-135,0.7],[-53,-153,0.9],[-25,-162,1],[3,-174,1.1],[22,-187,0.85]];
  for (const [left, top, size] of plates) {
    ctx.save();
    ctx.translate(left, top);
    ctx.scale(size, size);
    if (spikes === 'crystal') {
      paint("M-12 8 L-37-22-23-21-34-53-11-40-6-61 4-32 14-38 13 4Z", horn, shade, 2);
      paint("M-6-58 L-10-9-31-49-14-7 4 5Z", rock, null);
    } else if (spikes === 'bolt') {
      paint('M-12 8 L-48-27 -30-25 -54-62 -11-34 -22-35 14 2Z', horn, ink, 3);
    } else paint("M-12 8 L-18-13-34-36 Q-2-32 14 2Z", horn, ink, 3);
    paint("M-31-34 L-8-11 0 7-12 6-17-13Z", shade + "99", null);
    ctx.restore();
  }

  paint("M-97-87 Q-96-152-44-162 Q2-166 34-201 L68-179 Q71-122 53-87 Q29-42-49-58Z", gradient(-182, -56), ink, 4);
  paint("M-45-71 Q43-87 60-165 Q78-110 40-78 Q13-49-45-59Z", gradient(-146, -56, core, rock, shade));
  for (const [left, top] of [[-58,-138],[-24,-147],[9,-159],[35,-175]]) {
    ctx.save();
    ctx.translate(left, top);
    paint("M-24 2 L-18-13 6-23 23-7 15 15-9 30-22 17Z", gradient(-23, 27));
    paint("M-20 1 L5-15 18-7 2-21-16-12Z", edge, null);
    crack("M-19 9 L-6 14 4 6 16 4 M4 6 L1-4");
    ctx.restore();
  }
  crack("M-37-104 L-21-98-10-106 4-97 17-106 M-10-106 L-7-122");
  if (type === "space") {
    paint("M-28-150 l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z M6-162 l5 6-5 6-5-6Z M-9-94 l3 4-3 4-3-4Z", "white", null);
  }
  ctx.translate(0, -bob);
  leg(-65, 1, false);
  leg(34, -1, false);
  if (type === "dragon") {
    const crown = gradient(-36, 0, core, edge, rock);
    let mouth;
    for (const [left, top, angle, phase] of [[53,-314,0.12,0],[102,-231,0.08,2],[81,-155,-0.19,4]]) {
      ctx.save();
      ctx.translate(left + attack * 12, top + bob + 5 * Math.sin(time * 3 + phase));
      const neck = new Path2D();
      neck.moveTo(28 - left, -141 - top);
      neck.bezierCurveTo(100 - left, -166 - top, -67, -17, 0, 0);
      for (const [color, width] of [[ink,34],[rock,29],[edge,22],[shade,16]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke(neck);
      }
      ctx.rotate(angle + 0.06 * Math.sin(time * 3 + phase) - attack * .18);
      if (attack === 1 && phase === 2) mouth = ctx.getTransform().transformPoint({ x: 37, y: 10 });
      paint("M-7-4 L38-3 35 23 3 9Z", fire);
      paint("M-7 0 Q12 14 40 18 L35 25 Q9 24-12 9Z", crown);
      paint("M-13-8 Q-32-15-43-38 L-12-22-22-43 5-22 3-34 19-14Z", crown);
      paint("M-20 0 L-34-18-10-14 0-23 21-16 24-11 42-9 47 1 39 6 12 0-7 10Z", gradient(-24,8), ink, 3);
      paint("M0-15 L20-11 12-5 5-6Z", core);
      paint("M15 1 L19 8 22 2 M30 4 L34 11 37 5 M22 16 L26 10 29 17", core, null);
      ctx.scale(0.45 + attack * 1.6, 1);
      crack("M41 11 L71 5 65 14 96 7 87 14 110 10 M71 5 L85-6 97-5");
      ctx.restore();
    }
    ctx.restore();
    return mouth;
  }
  ctx.translate(52 + attack * 3, -185 + bob);
  ctx.rotate(-0.16 * attack + breath * 0.022);
  if (type === "ice") {
    ctx.rotate(-0.52);
    const mouth = attack === 1 && ctx.getTransform().transformPoint({ x: 51, y: 0 });
    paint("M-40 17 L-30-33-13-47 3-43 13-47 30-38 54-34 65-24 62-13 16-9 0 28Z", gradient(-46,20), ink, 3);
    paint("M-9-11 L59-14 45 24-7 15Z", shade);
    paint("M4-12 l5 9 5-9 6 7 4-8 6 9 5-9 6 7 5-8 5 9 5-9", core, null);
    paint("M-16 2 Q30 24 57 12 L51 27 Q21 39-22 24Z", gradient(9,33), ink, 3);
    paint("M-6-30 L23-28 9-20 0-21Z M46-24 l10 2-7 4Z", shade);
    paint("M3-27 L16-27 9-23Z", core, null);
    paint("M-35-14 L-14-26-2-14-15 6-38 8-24-4Z", gradient(-26,8));
    crack("M-29-13 L-17-10-10-16 M-17-10 L-19-2");
    ctx.restore();
    return mouth;
  }
  ctx.save();
  ctx.rotate(0.48 * attack);
  paint("M-8-7 L53 0 Q57 16 30 18 L4 22-13 10Z", gradient(0, 22));
  paint("M2 0 Q28-7 52 1 Q43 10 13 9Z", fire);
  ctx.restore();
  paint("M14-22 L25-49 32-19Z", horn);
  paint("M-22 3 L-18-26 Q0-46 24-28 L34-19 52-18 Q64-13 58-1 L39 3 12-1-4 13Z", gradient(-35, 9), ink, 3);
  paint("M19 0 L24 8 28 1 M36 3 L41 11 45 3", "#fff5cf");
  paint("M-5-22 Q-28-30-43-54 Q-40-26-22-17 L-7-10Z", horn);
  paint("M-27-9 L-5-20 9-5-8 15-32 9-18 3Z", gradient(-20, 15));
  crack("M-23-5 L-10-3-4-10 M-10-3 L-9 5");
  paint("M4-22 Q30-28 24-11 Q6 0 4-22Z", core, ink, 3);
  paint("M16-21 Q24-17 17-10 Q12-15 16-21 M44-10 Q54-16 50-8Z", ink, null);
  paint("M14-19 h4 v4 h-4Z", "white", null);
  paint("M-7-29 L11-35 29-22 21-19Z", gradient(-35, -20));
  const mouth = attack === 1 && ctx.getTransform().transformPoint({ x: 49, y: 12 });
  ctx.restore();
  return mouth;
}
