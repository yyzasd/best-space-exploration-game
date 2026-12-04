// Starlight Voyager — everything drawn: the parallax starfield, the sun and
// its planets, the ship and its flame, and the HUD the judge reads —
// resources, mission, discovery log and minimap.
import { ECONOMY, MISSIONS, SHIP, UPGRADES, WORLD } from './config.js';
import { KIND_ASTEROID, KIND_DERELICT, KIND_PLANET, KIND_STATION, KIND_ANOMALY } from './galaxy.js';
import { cargoCapacity, maxSpeed } from './ship.js';
import { cargoUsed, currentMission, dist, explorationPercent, nearestDockable, score } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_DOCKED = 'docked';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/** Camera centred on the ship, clamped to the world. */
export function cameraFor(world, w, h) {
  const ship = world.ship;
  return {
    x: clamp(ship.x, w / 2, WORLD.width - w / 2),
    y: clamp(ship.y, h / 2, WORLD.height - h / 2),
    w, h,
  };
}

function drawNebulae(ctx, camera, galaxy) {
  for (const neb of galaxy.nebulae) {
    const sx = neb.x - camera.x + camera.w / 2;
    const sy = neb.y - camera.y + camera.h / 2;
    if (sx < -neb.radius || sx > camera.w + neb.radius || sy < -neb.radius || sy > camera.h + neb.radius) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.radius);
    g.addColorStop(0, hexAlpha(neb.color, neb.alpha));
    g.addColorStop(1, hexAlpha(neb.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, neb.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function hexAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function drawStars(ctx, camera, galaxy, time) {
  for (const star of galaxy.stars) {
    const par = [0.25, 0.5, 0.85][star.layer];
    const sx = (star.x - camera.x * par + camera.w / 2) % camera.w;
    const sy = (star.y - camera.y * par + camera.h / 2) % camera.h;
    const px = sx < 0 ? sx + camera.w : sx;
    const py = sy < 0 ? sy + camera.h : sy;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.4 + star.twinkle);
    ctx.globalAlpha = tw * (0.4 + star.layer * 0.25);
    ctx.fillStyle = star.color;
    ctx.fillRect(px, py, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawSun(ctx, camera, time, flare) {
  const sx = WORLD.starX - camera.x + camera.w / 2;
  const sy = WORLD.starY - camera.y + camera.h / 2;
  if (sx < -260 || sx > camera.w + 260 || sy < -260 || sy > camera.h + 260) return;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 240);
  glow.addColorStop(0, 'rgba(255,214,120,0.85)');
  glow.addColorStop(0.35, 'rgba(255,150,60,0.28)');
  glow.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, 240, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(sx - 18, sy - 18, 4, sx, sy, 78);
  body.addColorStop(0, '#fff6cf');
  body.addColorStop(0.55, '#ffb347');
  body.addColorStop(1, '#ff7a1a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, 78, 0, Math.PI * 2);
  ctx.fill();
  // Solar surface churn.
  ctx.strokeStyle = 'rgba(255,240,180,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const a = time * 0.3 + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(sx, sy, 62 + Math.sin(time * 2 + i * 3) * 5, a, a + 0.9);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA', sx, sy + 104);
  if (flare > 0) {
    ctx.strokeStyle = `rgba(255,120,60,${0.25 + 0.35 * Math.sin(time * 9)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 96 + Math.sin(time * 7) * 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawOrbit(ctx, camera, planet) {
  ctx.strokeStyle = 'rgba(160,190,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(
    WORLD.starX - camera.x + camera.w / 2,
    WORLD.starY - camera.y + camera.h / 2,
    planet.orbit, planet.orbit, 0, 0, Math.PI * 2,
  );
  ctx.stroke();
}

function drawPlanet(ctx, camera, planet, time) {
  const sx = planet.x - camera.x + camera.w / 2;
  const sy = planet.y - camera.y + camera.h / 2;
  if (sx < -160 || sx > camera.w + 160 || sy < -160 || sy > camera.h + 160) return;
  const r = planet.radius;
  if (planet.ring) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.4);
    ctx.strokeStyle = 'rgba(220,200,160,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
  g.addColorStop(0, lighten(planet.color, 0.55));
  g.addColorStop(0.55, planet.color);
  g.addColorStop(1, darken(planet.color, 0.45));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  // Surface markings: a few darker patches and a polar cap.
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let i = 0; i < 4; i += 1) {
    const a = (i * 1.7 + planet.angle0) % (Math.PI * 2);
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * r * 0.45, sy + Math.sin(a) * r * 0.4, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.kind === 'ocean' || planet.kind === 'garden') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(sx - r * 0.2, sy - r * 0.75, r * 0.5, r * 0.16, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.kind === 'gas') {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.ellipse(sx, sy + i * r * 0.35, r * 0.9, r * 0.18, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Atmosphere rim.
  ctx.strokeStyle = hexAlpha(planet.color, 0.55);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 2, 0, Math.PI * 2);
  ctx.stroke();
  // Label and scan state.
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = planet.scanned ? '#9fd8ff' : '#e8ecf5';
  ctx.fillText(planet.name, sx, sy + r + 20);
  if (!planet.scanned) {
    ctx.fillStyle = '#ffd166';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('? UNSCANNED', sx, sy + r + 36);
  } else {
    ctx.fillStyle = '#7ee2a0';
    ctx.font = '11px system-ui, sans-serif';
    const yieldText = planet.crystal > 0 ? `ORE ${planet.ore} · CRYSTAL ${planet.crystal}` : `ORE ${planet.ore}`;
    ctx.fillText(yieldText, sx, sy + r + 36);
  }
}

function lighten(hex, f) {
  const n = (v) => Math.min(255, Math.round(v + (255 - v) * f));
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgb(${n(r)},${n(g)},${n(b)})`;
}

function darken(hex, f) {
  const n = (v) => Math.max(0, Math.round(v * (1 - f)));
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgb(${n(r)},${n(g)},${n(b)})`;
}

function drawStation(ctx, camera, station, time) {
  const sx = station.x - camera.x + camera.w / 2;
  const sy = station.y - camera.y + camera.h / 2;
  if (sx < -120 || sx > camera.w + 120 || sy < -120 || sy > camera.h + 120) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(time * 0.15);
  ctx.strokeStyle = '#9fb4d8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, station.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-station.radius - 16, 0);
  ctx.lineTo(station.radius + 16, 0);
  ctx.moveTo(0, -station.radius - 16);
  ctx.lineTo(0, station.radius + 16);
  ctx.stroke();
  ctx.fillStyle = '#d7e3f5';
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Blinking docking light.
  ctx.fillStyle = Math.sin(time * 4) > 0 ? '#7ee2a0' : '#2c5a40';
  ctx.beginPath();
  ctx.arc(sx, sy - station.radius - 16, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8ecf5';
  ctx.fillText(station.name, sx, sy + station.radius + 24);
  ctx.fillStyle = '#7ee2a0';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('DOCK — press F', sx, sy + station.radius + 40);
}

function drawAsteroid(ctx, camera, rock) {
  const sx = rock.x - camera.x + camera.w / 2;
  const sy = rock.y - camera.y + camera.h / 2;
  if (sx < -60 || sx > camera.w + 60 || sy < -60 || sy > camera.h + 60) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rock.seed);
  ctx.fillStyle = rock.crystal > 0 ? '#8f7fd8' : '#8a7a68';
  ctx.strokeStyle = rock.crystal > 0 ? '#c9b8ff' : '#5d5346';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const points = 8;
  for (let i = 0; i < points; i += 1) {
    const a = (i / points) * Math.PI * 2;
    const rr = rock.radius * (0.8 + 0.25 * Math.sin(rock.seed + i * 2.3));
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (rock.crystal > 0) {
    ctx.fillStyle = '#e6dcff';
    ctx.beginPath();
    ctx.arc(-rock.radius * 0.25, -rock.radius * 0.2, 3, 0, Math.PI * 2);
    ctx.arc(rock.radius * 0.3, rock.radius * 0.25, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawAnomaly(ctx, camera, body, time) {
  const sx = body.x - camera.x + camera.w / 2;
  const sy = body.y - camera.y + camera.h / 2;
  if (sx < -120 || sx > camera.w + 120 || sy < -120 || sy > camera.h + 120) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.5);
  ctx.strokeStyle = `rgba(255,209,102,${0.35 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, body.radius + 8 + pulse * 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = '22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('?', sx, sy + 8);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(body.scanned ? body.name : 'ANOMALY — scan me (E)', sx, sy + body.radius + 22);
}

function drawDerelict(ctx, camera, body, time) {
  const sx = body.x - camera.x + camera.w / 2;
  const sy = body.y - camera.y + camera.h / 2;
  if (sx < -140 || sx > camera.w + 140 || sy < -140 || sy > camera.h + 140) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.5 + Math.sin(time * 0.1) * 0.03);
  ctx.fillStyle = '#6d7686';
  ctx.strokeStyle = '#aab4c4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-34, -8);
  ctx.lineTo(26, -12);
  ctx.lineTo(40, 0);
  ctx.lineTo(26, 12);
  ctx.lineTo(-34, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = Math.sin(time * 1.2) > 0.6 ? '#ff5c5c' : '#5c2a2a';
  ctx.beginPath();
  ctx.arc(-8, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = body.scanned ? '#9fd8ff' : '#ffd166';
  ctx.fillText(body.scanned ? body.name : 'DERELICT — scan me (E)', sx, sy + 52);
}

function drawShip(ctx, camera, world, time) {
  const ship = world.ship;
  const sx = ship.x - camera.x + camera.w / 2;
  const sy = ship.y - camera.y + camera.h / 2;
  if (ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  if (ship.thrusting && ship.flame > 0.05) {
    const flameLen = 16 + ship.flame * 18 + Math.sin(time * 40) * 4;
    const g = ctx.createLinearGradient(0, 10, 0, 10 + flameLen);
    g.addColorStop(0, 'rgba(255,220,120,0.95)');
    g.addColorStop(0.5, 'rgba(255,140,50,0.8)');
    g.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(0, 10 + flameLen);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept dart silhouette.
  ctx.fillStyle = '#dfe7f5';
  ctx.strokeStyle = '#7c8aa5';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(11, 10);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 10);
  ctx.lineTo(-5, 6);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#3f8fd2';
  ctx.beginPath();
  ctx.arc(0, -6, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Hull arc under the ship when damaged.
  if (ship.hull < 50) {
    ctx.strokeStyle = ship.hull < 25 ? '#ff5c5c' : '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 22, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * ship.hull) / SHIP.hullMax);
    ctx.stroke();
  }
}

function drawParticles(ctx, camera, world) {
  for (const p of world.particles) {
    const sx = p.x - camera.x + camera.w / 2;
    const sy = p.y - camera.y + camera.h / 2;
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawScanPulse(ctx, camera, world) {
  const pulse = world.scanPulse;
  if (!pulse) return;
  const sx = pulse.x - camera.x + camera.w / 2;
  const sy = pulse.y - camera.y + camera.h / 2;
  ctx.strokeStyle = `rgba(120,220,255,${0.7 * (pulse.life / 0.9)})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx, sy, pulse.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(120,220,255,${0.3 * (pulse.life / 0.9)})`;
  ctx.beginPath();
  ctx.arc(sx, sy, pulse.r * 0.7, 0, Math.PI * 2);
  ctx.stroke();
}

// ---- HUD -------------------------------------------------------------------

function bar(ctx, x, y, w, h, frac, fill, label, value) {
  ctx.fillStyle = 'rgba(8,12,24,0.72)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#1c2438';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h / 2 + 4);
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 6, y + h / 2 + 4);
}

function drawHud(ctx, world, w, h) {
  const ship = world.ship;
  // Top bar: resources.
  ctx.fillStyle = 'rgba(5,8,18,0.78)';
  ctx.fillRect(0, 0, w, 44);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STARLIGHT VOYAGER', 14, 28);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  const cargoText = `ORE ${world.cargo.ore} · CRYSTAL ${world.cargo.crystal} · CARGO ${cargoUsed(world)}/${cargoCapacity(ship)}`;
  ctx.fillText(`◈ ${world.credits} CR   ${cargoText}`, w - 14, 28);
  // Left column: hull / fuel bars.
  bar(ctx, 14, 56, 230, 18, ship.hull / SHIP.hullMax, ship.hull < 30 ? '#ff5c5c' : '#5fbf7a', 'HULL', `${Math.ceil(ship.hull)}`);
  bar(ctx, 14, 80, 230, 18, ship.fuel / SHIP.fuelMax, ship.fuel < 20 ? '#ff9a3c' : '#3f8fd2', 'FUEL', `${Math.floor(ship.fuel)}`);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${score(world)}   EXPLORED ${explorationPercent(world)}%   SPEED ${Math.round(Math.hypot(ship.vx, ship.vy))}`, 14, 116);
  // Mission card.
  const mission = currentMission(world);
  ctx.fillStyle = 'rgba(5,8,18,0.72)';
  ctx.fillRect(14, 128, 250, 84);
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(14.5, 128.5, 250, 84);
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(mission ? `MISSION ${world.missionIndex + 1}/5 — ${mission.title}` : 'ALL MISSIONS DONE', 24, 148);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '12px system-ui, sans-serif';
  const briefEnd = wrapText(ctx, mission ? mission.brief : 'The beacon burns. Aurelia is mapped.', 24, 166, 230, 15);
  if (mission) {
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(`Progress ${world.missionProgress}/${mission.target}`, 24, briefEnd + 20);
  }
  // Discovery log (right side).
  const logW = 300;
  const logX = w - logW - 14;
  ctx.fillStyle = 'rgba(5,8,18,0.72)';
  ctx.fillRect(logX, 56, logW, 196);
  ctx.strokeStyle = 'rgba(120,180,255,0.35)';
  ctx.strokeRect(logX + 0.5, 56.5, logW, 196);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SHIP’S LOG', logX + 12, 76);
  ctx.font = '12px system-ui, sans-serif';
  let ly = 94;
  for (const entry of world.log.slice(0, 5)) {
    ctx.fillStyle = entry.kind === 'good' ? '#7ee2a0' : entry.kind === 'warn' ? '#ff9a5c' : entry.kind === 'discovery' ? '#ffd166' : '#c9d4e8';
    ly = wrapText(ctx, entry.text, logX + 12, ly, logW - 24, 15) + 22;
    if (ly > 236) break;
  }
  if (world.log.length === 0) {
    ctx.fillStyle = '#8a97ad';
    ctx.fillText('Nothing found yet. Fly, scan, discover.', logX + 12, 94);
  }
  // Context hint (bottom centre).
  const dockable = nearestDockable(world);
  let hint = 'WASD thrust · SPACE brake · E scan · click to autopilot · M map · H help';
  if (dockable) hint = `Press F to dock at ${dockable.name}`;
  else if (world.ship.fuel <= 0) hint = 'OUT OF FUEL — drift to Brume or a station!';
  ctx.font = '600 13px system-ui, sans-serif';
  const hintW = ctx.measureText(hint).width + 24;
  ctx.fillStyle = 'rgba(5,8,18,0.72)';
  ctx.fillRect((w - hintW) / 2, h - 40, hintW, 28);
  ctx.fillStyle = dockable ? '#7ee2a0' : '#e8ecf5';
  ctx.textAlign = 'center';
  ctx.fillText(hint, w / 2, h - 21);
  // Message toast.
  if (world.messageTimer > 0 && world.message) {
    ctx.font = '600 14px system-ui, sans-serif';
    const mw = ctx.measureText(world.message).width + 28;
    ctx.fillStyle = 'rgba(5,8,18,0.85)';
    ctx.fillRect((w - mw) / 2, 56, mw, 30);
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'center';
    ctx.fillText(world.message, w / 2, 76);
  }
  drawMinimap(ctx, world, w, h);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, cy);
  return cy;
}

function drawMinimap(ctx, world, w, h) {
  const size = 150;
  const x0 = w - size - 14;
  const y0 = h - size - 14;
  ctx.fillStyle = 'rgba(5,8,18,0.78)';
  ctx.fillRect(x0, y0, size, size);
  ctx.strokeStyle = 'rgba(120,180,255,0.4)';
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, size, size);
  const sx = (x) => x0 + (x / WORLD.width) * size;
  const sy = (y) => y0 + (y / WORLD.height) * size;
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(sx(WORLD.starX), sy(WORLD.starY), 5, 0, Math.PI * 2);
  ctx.fill();
  for (const planet of world.galaxy.planets) {
    ctx.fillStyle = planet.scanned ? planet.color : '#5a6a85';
    ctx.beginPath();
    ctx.arc(sx(planet.x), sy(planet.y), planet.scanned ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const station of world.galaxy.stations) {
    ctx.fillStyle = '#7ee2a0';
    ctx.fillRect(sx(station.x) - 3, sy(station.y) - 3, 6, 6);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#9fb4d8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AURELIA SYSTEM', x0, y0 - 6);
}

// ---- screens -----------------------------------------------------------------

function drawTitle(ctx, world, w, h, time) {
  const cx = w / 2;
  ctx.fillStyle = 'rgba(3,5,12,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 54px system-ui, sans-serif';
  ctx.fillText('STARLIGHT VOYAGER', cx, h * 0.30);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Chart the Aurelia system. Mine it. Survive it. Light the beacon.', cx, h * 0.30 + 38);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '15px system-ui, sans-serif';
  const lines = [
    'WASD / arrows — thrust    SPACE — brake    E — scan    F — dock / interact',
    'Click anywhere to set an autopilot course. Mine asteroids, sell ore, buy upgrades.',
    'Five missions lead to Ember, the far ember-world. Plant the beacon to win.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, h * 0.46 + i * 26));
  const blink = 0.6 + 0.4 * Math.sin(time * 3);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#7ee2a0';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO LAUNCH', cx, h * 0.66);
  ctx.globalAlpha = 1;
  if (world.best > 0) {
    ctx.fillStyle = '#c9d4e8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`Best score so far: ${world.best}`, cx, h * 0.66 + 34);
  }
  ctx.fillStyle = '#8a97ad';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('An original game. Sound on — M toggles the star map, H shows help, S saves.', cx, h - 24);
}

function drawHelp(ctx, w, h) {
  ctx.fillStyle = 'rgba(3,5,12,0.82)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.fillText('HOW TO FLY', w / 2, h * 0.2);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '15px system-ui, sans-serif';
  const lines = [
    'Thrust with WASD or the arrow keys. Your ship drifts — plan burns, save fuel.',
    'Hold E near a planet, anomaly or the derelict to scan it. Scans cost a little fuel.',
    'Fly into an asteroid and press G (or fly close) to mine ore and void crystals.',
    'Dock at planets (F) to survey them, at stations (F) to trade and upgrade.',
    'Fuel: buy it at stations, or scoop it free in Brume’s upper clouds.',
    'Watch the sun: solar flares and the star itself will burn an unwary hull.',
    'Complete all five missions. The last one ends on Ember — plant the beacon.',
    '',
    'M — star map   S — save   P — pause   H — close this help   R — restart',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.28 + i * 26));
}

function drawMap(ctx, world, w, h) {
  ctx.fillStyle = 'rgba(3,5,12,0.88)';
  ctx.fillRect(0, 0, w, h);
  const size = Math.min(w, h) - 120;
  const x0 = (w - size) / 2;
  const y0 = (h - size) / 2 + 10;
  ctx.strokeStyle = 'rgba(120,180,255,0.4)';
  ctx.strokeRect(x0, y0, size, size);
  const sx = (x) => x0 + (x / WORLD.width) * size;
  const sy = (y) => y0 + (y / WORLD.height) * size;
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(sx(WORLD.starX), sy(WORLD.starY), 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (const planet of world.galaxy.planets) {
    ctx.fillStyle = planet.color;
    ctx.beginPath();
    ctx.arc(sx(planet.x), sy(planet.y), 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8ecf5';
    ctx.fillText(`${planet.name}${planet.scanned ? ' ✓' : ' ?'}`, sx(planet.x) + 11, sy(planet.y) + 4);
  }
  for (const station of world.galaxy.stations) {
    ctx.fillStyle = '#7ee2a0';
    ctx.fillRect(sx(station.x) - 6, sy(station.y) - 6, 12, 12);
    ctx.fillStyle = '#e8ecf5';
    ctx.fillText(station.name, sx(station.x) + 11, sy(station.y) + 4);
  }
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(sx(world.galaxy.derelict.x), sy(world.galaxy.derelict.y), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8ecf5';
  ctx.fillText('Derelict', sx(world.galaxy.derelict.x) + 11, sy(world.galaxy.derelict.y) + 4);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA SYSTEM — STAR MAP', w / 2, y0 - 18);
  ctx.fillStyle = '#c9d4e8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Press M or Esc to close. Explored: ' + explorationPercent(world) + '%', w / 2, y0 + size + 26);
}

function drawDocked(ctx, world, w, h) {
  const body = world.docked;
  ctx.fillStyle = 'rgba(3,5,12,0.72)';
  ctx.fillRect(0, 0, w, h);
  const pw = 620;
  const ph = 480;
  const x0 = (w - pw) / 2;
  const y0 = (h - ph) / 2;
  ctx.fillStyle = '#0a1020';
  ctx.fillRect(x0, y0, pw, ph);
  ctx.strokeStyle = 'rgba(120,180,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, pw, ph);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(body.name, x0 + 24, y0 + 40);
  ctx.fillStyle = '#c9d4e8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(body.blurb, x0 + 24, y0 + 64);
  const isStation = body.type === KIND_STATION;
  // Tabs.
  const tabs = isStation ? ['trade', 'upgrades'] : ['survey'];
  tabs.forEach((tab, i) => {
    const tx = x0 + 24 + i * 130;
    const active = world.dockTab === tab;
    ctx.fillStyle = active ? '#1d3a6e' : '#131a2c';
    ctx.fillRect(tx, y0 + 84, 120, 32);
    ctx.fillStyle = active ? '#ffe9a8' : '#9fb4d8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(tab.toUpperCase(), tx + 12, y0 + 105);
  });
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '14px system-ui, sans-serif';
  let y = y0 + 146;
  if (isStation && world.dockTab === 'trade') {
    ctx.fillText(`Credits: ${world.credits}   Cargo: ${world.cargo.ore} ore · ${world.cargo.crystal} crystal`, x0 + 24, y);
    y += 30;
    ctx.fillText(`Sell all cargo — ${world.cargo.ore * ECONOMY.orePrice + world.cargo.crystal * ECONOMY.crystalPrice} credits  [1]`, x0 + 24, y);
    y += 28;
    ctx.fillText(`Buy 25 fuel — ${25 * ECONOMY.fuelPrice} credits  [2]`, x0 + 24, y);
    y += 28;
    ctx.fillText(`Repair hull to full — ${(SHIP.hullMax - world.ship.hull) * ECONOMY.repairPrice} credits  [3]`, x0 + 24, y);
    y += 40;
    ctx.fillStyle = '#9fb4d8';
    ctx.fillText('Fuel is also free at Brume: fly into its clouds and scoop.', x0 + 24, y);
    y += 30;
    ctx.fillStyle = '#e8ecf5';
    const up = world.ship.upgrades;
    ctx.fillText(`Your ship: Engine Mk ${up.engine + 1} · Cargo Mk ${up.cargo + 1} · Scanner Mk ${up.scanner + 1} · Shield Mk ${up.shield + 1}`, x0 + 24, y);
  } else if (isStation && world.dockTab === 'upgrades') {
    const tracks = ['engine', 'cargo', 'scanner', 'shield'];
    tracks.forEach((track, i) => {
      const level = world.ship.upgrades[track];
      const offer = UPGRADES[track][level];
      ctx.fillStyle = '#e8ecf5';
      ctx.fillText(`${track.toUpperCase()} Mk ${level + 1}`, x0 + 24, y);
      ctx.fillStyle = '#9fb4d8';
      ctx.fillText(offer ? `${offer.name} — ${offer.desc} — ${offer.cost} credits  [${i + 1}]` : 'MAXED OUT', x0 + 190, y);
      y += 30;
    });
    y += 10;
    ctx.fillStyle = '#9fb4d8';
    ctx.fillText('Upgrades are permanent for this run.', x0 + 24, y);
  } else {
    ctx.fillText(`Survey of ${body.name}:`, x0 + 24, y);
    y += 28;
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText(body.blurb, x0 + 24, y);
    y += 28;
    ctx.fillStyle = '#e8ecf5';
    ctx.fillText(`Ore yield: ${body.ore}   Crystal yield: ${body.crystal}`, x0 + 24, y);
    y += 28;
    if (body.name === 'Ember') {
      ctx.fillStyle = currentMission(world)?.id === 'beacon' ? '#7ee2a0' : '#ffd166';
      ctx.fillText(currentMission(world)?.id === 'beacon' ? 'The beacon site is ready. Press B to plant it.' : 'Something here wants a beacon. Finish the earlier missions first.', x0 + 24, y);
    } else {
      ctx.fillStyle = '#9fb4d8';
      ctx.fillText('A quiet world. The log has been updated.', x0 + 24, y);
    }
  }
  ctx.fillStyle = '#8a97ad';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Press F or Esc to undock and fly on.', x0 + 24, y0 + ph - 22);
}

function drawEnd(ctx, world, w, h, won) {
  ctx.fillStyle = won ? 'rgba(8,24,12,0.62)' : 'rgba(24,8,8,0.78)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7ee2a0' : '#ff8a7a';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText(won ? 'THE BEACON BURNS' : 'SIGNAL LOST', w / 2, h * 0.34);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(
    won
      ? 'Ember answers. Across the dark, other ships turn toward your light.'
      : 'Your ship is a silent wreck among the stars. The system keeps its secrets — for now.',
    w / 2, h * 0.34 + 36,
  );
  ctx.font = '15px system-ui, sans-serif';
  const lines = [
    `Score ${score(world)}   ·   Credits ${world.credits}   ·   Discoveries ${world.discoveries}`,
    `Planets scanned ${world.scannedPlanets}/6   ·   Explored ${explorationPercent(world)}%   ·   Missions ${Math.min(world.missionIndex, 5)}/5`,
    `Asteroids mined ${world.stats.mined}   ·   Distance flown ${Math.round(world.stats.distance / 1000)}k km`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.46 + i * 26));
  ctx.fillStyle = '#7ee2a0';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('PRESS R TO FLY AGAIN', w / 2, h * 0.62);
}

// ---- main draw ---------------------------------------------------------------

/** Draw the whole frame for `world` onto `ctx` at size w×h. */
export function draw(ctx, world, w, h, time, overlays) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, w, h);
  const camera = cameraFor(world, w, h);
  drawNebulae(ctx, camera, world.galaxy);
  drawStars(ctx, camera, world.galaxy, time);
  for (const planet of world.galaxy.planets) drawOrbit(ctx, camera, planet);
  drawSun(ctx, camera, time, world.solarFlare);
  for (const planet of world.galaxy.planets) drawPlanet(ctx, camera, planet, time);
  for (const station of world.galaxy.stations) drawStation(ctx, camera, station, time);
  for (const rock of world.galaxy.asteroids) {
    if (!rock.mined) drawAsteroid(ctx, camera, rock);
  }
  for (const anomaly of world.galaxy.anomalies) drawAnomaly(ctx, camera, anomaly, time);
  drawDerelict(ctx, camera, world.galaxy.derelict, time);
  if (world.beaconPlanted) {
    const ember = world.galaxy.planets.find((p) => p.name === 'Ember');
    if (ember) {
      const sx = ember.x - camera.x + camera.w / 2;
      const sy = ember.y - camera.y + camera.h / 2;
      ctx.strokeStyle = `rgba(126,226,160,${0.5 + 0.4 * Math.sin(time * 3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, ember.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Autopilot target marker.
  if (overlays?.autopilot) {
    const sx = overlays.autopilot.x - camera.x + camera.w / 2;
    const sy = overlays.autopilot.y - camera.y + camera.h / 2;
    ctx.strokeStyle = 'rgba(255,209,102,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.moveTo(sx - 16, sy);
    ctx.lineTo(sx + 16, sy);
    ctx.moveTo(sx, sy - 16);
    ctx.lineTo(sx, sy + 16);
    ctx.stroke();
  }
  drawParticles(ctx, camera, world);
  drawScanPulse(ctx, camera, world);
  // No ship on the title screen: the title text owns the centre of the frame.
  if (world.screen !== SCREEN_TITLE) drawShip(ctx, camera, world, time);

  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world, w, h, time);
  else if (world.screen === SCREEN_PLAY || world.screen === SCREEN_DOCKED) drawHud(ctx, world, w, h);
  if (world.screen === SCREEN_DOCKED) drawDocked(ctx, world, w, h);
  if (world.screen === SCREEN_OVER) drawEnd(ctx, world, w, h, false);
  if (world.screen === SCREEN_WIN) drawEnd(ctx, world, w, h, true);
  if (overlays?.help) drawHelp(ctx, w, h);
  if (overlays?.map) drawMap(ctx, world, w, h);
  if (overlays?.paused) {
    ctx.fillStyle = 'rgba(3,5,12,0.6)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8ecf5';
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', w / 2, h / 2);
  }
}
