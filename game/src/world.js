// Starlight Voyager — the game state: missions, economy, scanning, mining,
// collisions and the discovery log. The world is the ship plus the galaxy
// plus everything the player has earned, found or broken.
import { ECONOMY, MISSIONS, SHIP, UPGRADES, WORLD } from './config.js';
import { buildGalaxy, advanceGalaxy, KIND_ASTEROID, KIND_DERELICT, KIND_PLANET, KIND_STATION, KIND_ANOMALY } from './galaxy.js';
import { createShip, cargoCapacity, damageShip, scanRange, stepShip } from './ship.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_DOCKED = 'docked';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

export const EVENT_OVER = 1;
export const EVENT_WIN = 2;

export const SEED = 20261204;

export function createWorld(seed = SEED) {
  const galaxy = buildGalaxy(seed);
  const ship = createShip();
  ship.x = galaxy.stations[0].x + 140;
  ship.y = galaxy.stations[0].y + 60;
  ship.fuel = ECONOMY.startFuel;
  return {
    seed,
    galaxy,
    ship,
    screen: SCREEN_TITLE,
    time: 0,
    credits: ECONOMY.startCredits,
    cargo: { ore: 0, crystal: 0 },
    discoveries: 0,
    scannedPlanets: 0,
    soldOre: 0,
    collectedCrystals: 0,
    missionIndex: 0,
    missionProgress: 0,
    log: [],
    scanPulse: null,
    docked: null,
    dockTab: 'trade',
    message: '',
    messageTimer: 0,
    solarFlare: 0,
    flareTimer: 18,
    particles: [],
    beaconPlanted: false,
    stats: { mined: 0, scanned: 0, distance: 0, trades: 0 },
    best: 0,
    muted: false,
  };
}

export function currentMission(world) {
  return MISSIONS[world.missionIndex] ?? null;
}

export function cargoUsed(world) {
  return world.cargo.ore + world.cargo.crystal;
}

/** Add a line to the discovery log (newest first, capped). */
export function addLog(world, text, kind = 'info') {
  world.log.unshift({ text, kind, at: world.time });
  if (world.log.length > 9) world.log.length = 9;
}

export function setMessage(world, text) {
  world.message = text;
  world.messageTimer = 3.2;
}

function advanceMission(world) {
  const mission = currentMission(world);
  if (!mission) return;
  if (world.missionProgress >= mission.target) {
    const reward = 25 + world.missionIndex * 15;
    world.credits += reward;
    addLog(world, `Mission complete: ${mission.title} — +${reward} credits.`, 'good');
    world.missionIndex += 1;
    world.missionProgress = 0;
    const next = currentMission(world);
    if (next) addLog(world, `New mission: ${next.title} — ${next.brief}`, 'mission');
  }
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest dockable body (planet or station) within docking range. */
export function nearestDockable(world) {
  const ship = world.ship;
  let best = null;
  let bestD = 170;
  const consider = (body) => {
    const d = dist(ship.x, ship.y, body.x, body.y) - body.radius;
    if (d < bestD) {
      bestD = d;
      best = body;
    }
  };
  for (const planet of world.galaxy.planets) consider(planet);
  for (const station of world.galaxy.stations) consider(station);
  return best;
}

/** The nearest scannable thing (planet, anomaly, derelict) in scan range. */
function nearestScannable(world) {
  const ship = world.ship;
  const range = scanRange(ship);
  let best = null;
  let bestD = range;
  const consider = (body) => {
    if (body.scanned) return;
    const d = dist(ship.x, ship.y, body.x, body.y) - body.radius;
    if (d < bestD) {
      bestD = d;
      best = body;
    }
  };
  for (const planet of world.galaxy.planets) consider(planet);
  for (const anomaly of world.galaxy.anomalies) consider(anomaly);
  consider(world.galaxy.derelict);
  return best;
}

/** Fire the scanner. Returns the body scanned, or null. */
export function scan(world) {
  const ship = world.ship;
  if (ship.scanTimer > 0) return null;
  if (ship.fuel < SHIP.fuelPerScan) {
    setMessage(world, 'Not enough fuel to scan.');
    return null;
  }
  ship.fuel -= SHIP.fuelPerScan;
  ship.scanTimer = SHIP.scanCooldown;
  world.scanPulse = { x: ship.x, y: ship.y, r: 20, max: scanRange(ship), life: 0.9 };
  const target = nearestScannable(world);
  if (!target) {
    addLog(world, 'Scan: nothing new in range. The dark keeps its secrets.', 'info');
    return null;
  }
  target.scanned = true;
  world.discoveries += 1;
  world.stats.scanned += 1;
  const kind = target.type === KIND_PLANET ? 'planet' : target.type === KIND_DERELICT ? 'derelict' : 'anomaly';
  addLog(world, `Scanned ${target.name} — ${target.blurb}`, 'discovery');
  if (kind === 'planet') {
    world.scannedPlanets += 1;
    if (currentMission(world)?.id === 'survey') world.missionProgress = world.scannedPlanets;
  }
  if (kind === 'derelict' && currentMission(world)?.id === 'derelict') world.missionProgress = 1;
  if (kind === 'anomaly') world.credits += 12;
  advanceMission(world);
  return target;
}

/** Mine the nearest asteroid in range. Returns what was collected. */
export function mine(world) {
  const ship = world.ship;
  if (cargoUsed(world) >= cargoCapacity(ship)) {
    setMessage(world, 'Cargo hold is full — sell at a station.');
    return null;
  }
  let best = null;
  let bestD = 90;
  for (const rock of world.galaxy.asteroids) {
    if (rock.mined) continue;
    const d = dist(ship.x, ship.y, rock.x, rock.y) - rock.radius;
    if (d < bestD) {
      bestD = d;
      best = rock;
    }
  }
  if (!best) return null;
  best.mined = true;
  world.stats.mined += 1;
  if (best.crystal > 0) {
    world.cargo.crystal += best.crystal;
    world.collectedCrystals += best.crystal;
    addLog(world, `Mined ${best.crystal} void crystal${best.crystal > 1 ? 's' : ''} from an asteroid.`, 'good');
    if (currentMission(world)?.id === 'crystals') world.missionProgress = world.collectedCrystals;
  } else {
    world.cargo.ore += best.ore;
    addLog(world, `Mined ${best.ore} ore from an asteroid.`, 'good');
  }
  burst(world, best.x, best.y, 14, '#d8b078');
  advanceMission(world);
  return best;
}

export function burst(world, x, y, count, color) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 160;
    world.particles.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      life: 0.5 + Math.random() * 0.5, max: 1, color, size: 1.5 + Math.random() * 2.5,
    });
  }
}

/** Dock at a planet or station: opens the docked panel. */
export function dock(world) {
  const body = nearestDockable(world);
  if (!body) return false;
  world.docked = body;
  world.screen = SCREEN_DOCKED;
  world.dockTab = body.type === KIND_STATION ? 'trade' : 'survey';
  if (body.type === KIND_PLANET && !body.scanned) {
    body.scanned = true;
    world.discoveries += 1;
    world.scannedPlanets += 1;
    addLog(world, `Landed on ${body.name} — ${body.blurb}`, 'discovery');
    if (currentMission(world)?.id === 'survey') world.missionProgress = world.scannedPlanets;
    advanceMission(world);
  }
  return true;
}

export function undock(world) {
  world.docked = null;
  world.screen = SCREEN_PLAY;
  const ship = world.ship;
  const body = world.docked;
  void body;
  ship.vx = 0;
  ship.vy = 0;
}

/** Plant the survey beacon on Ember: wins the game. */
export function plantBeacon(world) {
  const ember = world.galaxy.planets.find((p) => p.name === 'Ember');
  if (!ember) return false;
  if (dist(world.ship.x, world.ship.y, ember.x, ember.y) - ember.radius > 170) return false;
  if (currentMission(world)?.id !== 'beacon') {
    setMessage(world, 'The beacon needs the final mission first. Keep exploring.');
    return false;
  }
  world.beaconPlanted = true;
  world.missionProgress = 1;
  advanceMission(world);
  world.screen = SCREEN_WIN;
  return true;
}

// ---- economy ---------------------------------------------------------------

export function sellCargo(world) {
  const { ore, crystal } = world.cargo;
  if (ore === 0 && crystal === 0) return 0;
  const gained = ore * ECONOMY.orePrice + crystal * ECONOMY.crystalPrice;
  world.credits += gained;
  world.soldOre += ore;
  world.stats.trades += 1;
  addLog(world, `Sold ${ore} ore and ${crystal} crystal for ${gained} credits.`, 'good');
  world.cargo.ore = 0;
  world.cargo.crystal = 0;
  if (currentMission(world)?.id === 'ore-run') world.missionProgress = world.soldOre;
  advanceMission(world);
  return gained;
}

export function buyFuel(world, amount) {
  const cost = amount * ECONOMY.fuelPrice;
  if (world.credits < cost) return false;
  if (world.ship.fuel >= SHIP.fuelMax) return false;
  const room = SHIP.fuelMax - world.ship.fuel;
  const bought = Math.min(amount, room);
  world.credits -= bought * ECONOMY.fuelPrice;
  world.ship.fuel += bought;
  return true;
}

export function repair(world) {
  const missing = SHIP.hullMax - world.ship.hull;
  if (missing <= 0) return false;
  const cost = missing * ECONOMY.repairPrice;
  if (world.credits < cost) return false;
  world.credits -= cost;
  world.ship.hull = SHIP.hullMax;
  return true;
}

export function buyUpgrade(world, track) {
  const level = world.ship.upgrades[track];
  const offer = UPGRADES[track][level];
  if (!offer) return false;
  if (world.credits < offer.cost) return false;
  world.credits -= offer.cost;
  world.ship.upgrades[track] += 1;
  addLog(world, `Installed ${offer.name}.`, 'good');
  return true;
}

// ---- the tick --------------------------------------------------------------

/**
 * Advance the world one fixed step. `input` is {x, y, brake, scan, mine,
 * dock, beacon}. Returns event flags (EVENT_OVER / EVENT_WIN).
 */
export function step(world, input, dt) {
  world.time += dt;
  if (world.screen !== SCREEN_PLAY) return 0;
  const ship = world.ship;
  const prevX = ship.x;
  const prevY = ship.y;
  stepShip(ship, input, dt);
  world.stats.distance += Math.hypot(ship.x - prevX, ship.y - prevY);

  // Keep the ship inside the system.
  const margin = 40;
  if (ship.x < margin || ship.x > WORLD.width - margin) {
    ship.vx = -ship.vx * 0.4;
    ship.x = Math.max(margin, Math.min(WORLD.width - margin, ship.x));
  }
  if (ship.y < margin || ship.y > WORLD.height - margin) {
    ship.vy = -ship.vy * 0.4;
    ship.y = Math.max(margin, Math.min(WORLD.height - margin, ship.y));
  }

  advanceGalaxy(world.galaxy, dt);
  world.messageTimer = Math.max(0, world.messageTimer - dt);

  // Solar flare events: the star throws a tantrum every ~25 s.
  world.flareTimer -= dt;
  if (world.flareTimer <= 0) {
    world.flareTimer = 22 + Math.random() * 10;
    world.solarFlare = 4;
    addLog(world, 'Solar flare! Radiation spikes — keep clear of the star.', 'warn');
  }
  if (world.solarFlare > 0) {
    world.solarFlare -= dt;
    const dStar = dist(ship.x, ship.y, WORLD.starX, WORLD.starY);
    if (dStar < 900 && ship.invulnerable <= 0) {
      const taken = damageShip(ship, 6 * dt);
      if (taken > 0) addLog(world, 'Flare radiation scorches the hull!', 'warn');
    }
  }

  // Fuel scooping at the gas giant Brume.
  const brume = world.galaxy.planets.find((p) => p.name === 'Brume');
  if (brume && dist(ship.x, ship.y, brume.x, brume.y) - brume.radius < 60) {
    const scooped = Math.min(SHIP.scoopRate * dt, SHIP.fuelMax - ship.fuel);
    if (scooped > 0.01) {
      ship.fuel += scooped;
      if (Math.random() < dt * 2) addLog(world, 'Scooping hydrogen from Brume’s clouds…', 'info');
    }
  }

  // Asteroid collisions.
  for (const rock of world.galaxy.asteroids) {
    if (rock.mined) continue;
    const d = dist(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.radius + SHIP.radius) {
      const speed = Math.hypot(ship.vx, ship.vy);
      const taken = damageShip(ship, 4 + speed / 22);
      if (taken > 0) {
        burst(world, ship.x, ship.y, 12, '#ff9a5c');
        addLog(world, `Asteroid strike! Hull -${taken}.`, 'warn');
        // Bounce off the rock.
        const nx = (ship.x - rock.x) / (d || 1);
        const ny = (ship.y - rock.y) / (d || 1);
        ship.vx = nx * 120;
        ship.vy = ny * 120;
        ship.x = rock.x + nx * (rock.radius + SHIP.radius + 2);
        ship.y = rock.y + ny * (rock.radius + SHIP.radius + 2);
      }
    }
  }

  // The star itself is hot.
  if (dist(ship.x, ship.y, WORLD.starX, WORLD.starY) < 190) {
    const taken = damageShip(ship, 10 * dt);
    if (taken > 0) addLog(world, 'Too close to Aurelia! The hull is burning.', 'warn');
  }

  // Particles and scan pulse decay.
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    p.vy *= 0.98;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.scanPulse) {
    world.scanPulse.life -= dt;
    world.scanPulse.r += (world.scanPulse.max - world.scanPulse.r) * dt * 3;
    if (world.scanPulse.life <= 0) world.scanPulse = null;
  }

  // Out of fuel far from help: drift, then rescue costs the run.
  if (ship.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 8) {
    ship.hull -= 2 * dt;
    if (Math.random() < dt * 0.5) addLog(world, 'Adrift with empty tanks. Life support is failing…', 'warn');
  }

  if (ship.hull <= 0) {
    world.screen = SCREEN_OVER;
    world.best = Math.max(world.best, score(world));
    return EVENT_OVER;
  }
  return 0;
}

/** Score: credits earned plus discoveries, for the end screens. */
export function score(world) {
  return Math.round(world.credits + world.discoveries * 15 + world.stats.mined * 2);
}

/** Exploration progress: share of the system scanned. */
export function explorationPercent(world) {
  const total = world.galaxy.planets.length + world.galaxy.anomalies.length + 1;
  const done = world.galaxy.planets.filter((p) => p.scanned).length
    + world.galaxy.anomalies.filter((a) => a.scanned).length
    + (world.galaxy.derelict.scanned ? 1 : 0);
  return Math.round((done / total) * 100);
}
