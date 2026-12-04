// Starlight Voyager — the ship: thrust, drift, fuel, hull and upgrades.
// Physics is arcade-Newtonian: thrust accelerates, drag bleeds speed slowly,
// so a route is a decision about fuel, not just a straight line.
import { SHIP } from './config.js';

export function createShip() {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    hull: SHIP.hullMax,
    fuel: 0,
    upgrades: { engine: 0, cargo: 0, scanner: 0, shield: 0 },
    scanTimer: 0,
    invulnerable: 0,
    flame: 0,
  };
}

export function maxSpeed(ship) {
  return SHIP.maxSpeed * (1 + 0.25 * ship.upgrades.engine);
}

export function thrustPower(ship) {
  return SHIP.thrust * (1 + 0.2 * ship.upgrades.engine);
}

export function cargoCapacity(ship) {
  return SHIP.cargoBase + [0, 10, 24][ship.upgrades.cargo];
}

export function scanRange(ship) {
  return SHIP.scanRange * (1 + 0.45 * ship.upgrades.scanner);
}

export function shieldFactor(ship) {
  return 1 - 0.35 * ship.upgrades.shield;
}

/**
 * Step the ship one tick. `input` is {x, y, brake} in -1..1; returns the
 * fuel burned this tick.
 */
export function stepShip(ship, input, dt) {
  ship.scanTimer = Math.max(0, ship.scanTimer - dt);
  ship.invulnerable = Math.max(0, ship.invulnerable - dt);
  let burned = 0;
  const ax = input.x * thrustPower(ship);
  const ay = input.y * thrustPower(ship);
  const pushing = input.x !== 0 || input.y !== 0;
  if (pushing && ship.fuel > 0) {
    ship.vx += ax * dt;
    ship.vy += ay * dt;
    ship.angle = Math.atan2(input.y, input.x);
    ship.thrusting = true;
    ship.flame = Math.min(1, ship.flame + dt * 8);
    burned = SHIP.fuelPerThrust * dt;
    ship.fuel = Math.max(0, ship.fuel - burned);
  } else {
    ship.thrusting = false;
    ship.flame = Math.max(0, ship.flame - dt * 6);
  }
  if (input.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
  }
  // Drag: gentle, so drift is visible but the ship settles.
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = maxSpeed(ship);
  if (speed > cap) {
    ship.vx = (ship.vx / speed) * cap;
    ship.vy = (ship.vy / speed) * cap;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  return burned;
}

/** Damage the hull, reduced by shielding; returns the damage actually taken. */
export function damageShip(ship, amount) {
  if (ship.invulnerable > 0) return 0;
  const taken = Math.max(1, Math.round(amount * shieldFactor(ship)));
  ship.hull = Math.max(0, ship.hull - taken);
  ship.invulnerable = 0.8;
  return taken;
}
