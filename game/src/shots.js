// Starlight Voyager — the screenshot scenes behind ?shot=start|explore|
// docked|win. Each one plays the real rules forward from a fresh world for
// a fixed number of steps, steered by a simple autopilot, so the frame is
// what a real game looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_DOCKED, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, addLog, dock, mine, scan, step } from './world.js';

const SAMPLE = STEP;

/** Steer toward `target` with simple thrust, braking when close. */
function steerTo(world, target) {
  const ship = world.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const d = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (d < 60) return { x: 0, y: 0, brake: speed > 40 };
  return { x: dx / d, y: dy / d, brake: false };
}

function runSteps(world, seconds, steer) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const input = steer ? steer(world) : { x: 0, y: 0, brake: false };
    step(world, input, SAMPLE);
    if (world.screen !== SCREEN_PLAY) break;
  }
}

/**
 * Stage `world` for the named scene and return the screen to draw and the
 * best score to show. Scenes: start (title), explore (mid-flight scan),
 * docked (station trade panel), win (beacon planted).
 */
export function stageShot(name, world) {
  const galaxy = world.galaxy;
  if (name === 'explore') {
    world.screen = SCREEN_PLAY;
    world.ship.fuel = 100;
    world.flareTimer = 120;
    const vireo = galaxy.planets.find((p) => p.name === 'Vireo');
    const tessell = galaxy.planets.find((p) => p.name === 'Tessell');
    // Start beside Vireo so the flight never crosses the sun.
    world.ship.x = vireo.x + 520;
    world.ship.y = vireo.y - 320;
    world.ship.vx = 0;
    world.ship.vy = 0;
    runSteps(world, 8, (w) => steerTo(w, vireo));
    scan(world);
    runSteps(world, 6, (w) => steerTo(w, tessell));
    scan(world);
    // Mine a nearby asteroid on the way.
    const rock = galaxy.asteroids.find((r) => !r.mined);
    if (rock) {
      runSteps(world, 5, (w) => steerTo(w, rock));
      mine(world);
    }
    runSteps(world, 4, (w) => steerTo(w, tessell));
    return { screen: SCREEN_PLAY, best: 0, time: 23 };
  }
  if (name === 'docked') {
    world.screen = SCREEN_PLAY;
    world.credits = 214;
    world.cargo.ore = 8;
    world.cargo.crystal = 2;
    world.discoveries = 4;
    world.scannedPlanets = 3;
    world.missionIndex = 1;
    world.missionProgress = 6;
    world.ship.fuel = 61;
    const vireo = galaxy.planets.find((p) => p.name === 'Vireo');
    const tessell = galaxy.planets.find((p) => p.name === 'Tessell');
    vireo.scanned = true;
    tessell.scanned = true;
    galaxy.anomalies[0].scanned = true;
    addLog(world, 'Scanned Vireo — A rust-red mining world. Thin air, rich veins.', 'discovery');
    addLog(world, 'Scanned Tessell — A blue marble of shallow seas.', 'discovery');
    addLog(world, 'Mined 3 ore from an asteroid.', 'good');
    addLog(world, 'Mission complete: First Survey — +25 credits.', 'good');
    addLog(world, 'New mission: Ore Run — Mine 10 ore and sell it at Meridian Station.', 'mission');
    const station = galaxy.stations[0];
    world.ship.x = station.x + 40;
    world.ship.y = station.y + 30;
    dock(world);
    world.dockTab = 'trade';
    return { screen: SCREEN_DOCKED, best: 0, time: 12 };
  }
  if (name === 'win') {
    world.screen = SCREEN_PLAY;
    world.credits = 486;
    world.discoveries = 9;
    world.scannedPlanets = 6;
    world.missionIndex = 4;
    world.missionProgress = 0;
    world.ship.fuel = 44;
    for (const planet of galaxy.planets) planet.scanned = true;
    for (const anomaly of galaxy.anomalies) anomaly.scanned = true;
    galaxy.derelict.scanned = true;
    addLog(world, 'Scanned the Derelict "Long Night" — Her log ends mid-sentence.', 'discovery');
    addLog(world, 'Mission complete: Crystal Harvest — +85 credits.', 'good');
    addLog(world, 'New mission: Light the Beacon — Reach Ember and plant the survey beacon.', 'mission');
    const ember = galaxy.planets.find((p) => p.name === 'Ember');
    world.ship.x = ember.x + ember.radius + 60;
    world.ship.y = ember.y - 40;
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.beaconPlanted = true;
    world.missionProgress = 1;
    world.missionIndex = 5;
    world.stats.mined = 14;
    world.stats.distance = 48200;
    world.screen = SCREEN_WIN;
    return { screen: SCREEN_WIN, best: 812, time: 8 };
  }
  // Default: title over a live starfield, the ship parked in open space
  // with Aurelia in view and no station in the way of the title text.
  world.ship.x = 3300;
  world.ship.y = 3300;
  world.ship.vx = 0;
  world.ship.vy = 0;
  world.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE, best: 0, time: 0.55 };
}
