// Starlight Voyager — save and load through localStorage, guarded so the
// game still runs where storage is unavailable (private mode, hosted sites).
import { SAVE_KEY } from './config.js';

export function saveGame(world) {
  try {
    const data = {
      credits: world.credits,
      cargo: world.cargo,
      discoveries: world.discoveries,
      scannedPlanets: world.scannedPlanets,
      soldOre: world.soldOre,
      collectedCrystals: world.collectedCrystals,
      missionIndex: world.missionIndex,
      missionProgress: world.missionProgress,
      beaconPlanted: world.beaconPlanted,
      ship: {
        x: world.ship.x, y: world.ship.y,
        hull: world.ship.hull, fuel: world.ship.fuel,
        upgrades: world.ship.upgrades,
      },
      planets: world.galaxy.planets.map((p) => ({ id: p.id, scanned: p.scanned })),
      anomalies: world.galaxy.anomalies.map((a) => ({ id: a.id, scanned: a.scanned })),
      derelict: world.galaxy.derelict.scanned,
      log: world.log,
      best: world.best,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(world) {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    world.credits = data.credits ?? world.credits;
    world.cargo = data.cargo ?? world.cargo;
    world.discoveries = data.discoveries ?? 0;
    world.scannedPlanets = data.scannedPlanets ?? 0;
    world.soldOre = data.soldOre ?? 0;
    world.collectedCrystals = data.collectedCrystals ?? 0;
    world.missionIndex = data.missionIndex ?? 0;
    world.missionProgress = data.missionProgress ?? 0;
    world.beaconPlanted = data.beaconPlanted ?? false;
    Object.assign(world.ship, data.ship ?? {});
    world.ship.vx = 0;
    world.ship.vy = 0;
    for (const saved of data.planets ?? []) {
      const planet = world.galaxy.planets.find((p) => p.id === saved.id);
      if (planet) planet.scanned = saved.scanned;
    }
    for (const saved of data.anomalies ?? []) {
      const anomaly = world.galaxy.anomalies.find((a) => a.id === saved.id);
      if (anomaly) anomaly.scanned = saved.scanned;
    }
    world.galaxy.derelict.scanned = data.derelict ?? false;
    world.log = data.log ?? [];
    world.best = data.best ?? 0;
    return true;
  } catch {
    return false;
  }
}

export function hasSave() {
  try {
    return window.localStorage.getItem(SAVE_KEY) !== null;
  } catch {
    return false;
  }
}
