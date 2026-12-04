// Starlight Voyager — the Aurelia system: one star, six planets on real
// orbits, two stations, asteroid belts and the anomalies worth finding.
// Everything is placed from a seed, so the map is the same every run.
import { WORLD } from './config.js';
import { mulberry32, pick, range, rangeInt } from './random.js';

export const KIND_PLANET = 'planet';
export const KIND_STATION = 'station';
export const KIND_ASTEROID = 'asteroid';
export const KIND_ANOMALY = 'anomaly';
export const KIND_DERELICT = 'derelict';
export const KIND_GATE = 'gate';

const PLANET_DEFS = [
  { name: 'Vireo', kind: 'rocky', color: '#c98a4b', ring: false, radius: 46, orbit: 620, ore: 3, crystal: 0, blurb: 'A rust-red mining world. Thin air, rich veins.' },
  { name: 'Tessell', kind: 'ocean', color: '#3f8fd2', ring: false, radius: 58, orbit: 980, ore: 1, crystal: 0, blurb: 'A blue marble of shallow seas. Old survey drones still ping here.' },
  { name: 'Karg', kind: 'volcanic', color: '#d95f2e', ring: false, radius: 52, orbit: 1380, ore: 4, crystal: 1, blurb: 'Lava rivers under a sulphur sky. Crystals grow in the cooling flows.' },
  { name: 'Halcyon', kind: 'garden', color: '#5fb878', ring: true, radius: 64, orbit: 1850, ore: 2, crystal: 1, blurb: 'Green continents, white cloud spirals. The prettiest rock in the system.' },
  { name: 'Brume', kind: 'gas', color: '#b98ad4', ring: true, radius: 92, orbit: 2450, ore: 0, crystal: 2, blurb: 'A violet gas giant. Scoop fuel from its upper clouds — carefully.' },
  { name: 'Ember', kind: 'ember', color: '#e8b13c', ring: false, radius: 50, orbit: 3050, ore: 5, crystal: 3, blurb: 'The far ember-world. Something ancient sleeps in its dark side.' },
];

/**
 * Build the whole system for `seed`. Returns planets, stations, asteroids,
 * anomalies, the derelict and the background starfield.
 */
export function buildGalaxy(seed) {
  const random = mulberry32(seed);
  const planets = PLANET_DEFS.map((def, index) => {
    const angle = range(random, 0, Math.PI * 2);
    const speed = (0.02 + random() * 0.012) * (index % 2 === 0 ? 1 : -1);
    return {
      ...def,
      id: `planet-${index}`,
      type: KIND_PLANET,
      orbit: def.orbit,
      angle,
      speed,
      x: WORLD.starX + Math.cos(angle) * def.orbit,
      y: WORLD.starY + Math.sin(angle) * def.orbit,
      scanned: false,
      mined: 0,
      angle0: angle,
    };
  });

  const stations = [
    {
      id: 'station-meridian', type: KIND_STATION, name: 'Meridian Station',
      x: WORLD.starX + 760, y: WORLD.starY - 420, radius: 34,
      blurb: 'The system hub. Buy fuel, sell ore, fit upgrades.',
    },
    {
      id: 'station-wayfarer', type: KIND_STATION, name: 'Wayfarer Outpost',
      x: WORLD.starX - 2150, y: WORLD.starY + 1750, radius: 28,
      blurb: 'A lonely fuel stop on the road to the outer belt.',
    },
  ];

  // Two asteroid belts: one rocky inner belt, one crystal-rich Ember belt.
  const asteroids = [];
  const belt = (centre, count, radiusMin, radiusMax, crystalChance) => {
    for (let i = 0; i < count; i += 1) {
      const a = range(random, 0, Math.PI * 2);
      const r = range(random, radiusMin, radiusMax);
      const crystal = random() < crystalChance;
      asteroids.push({
        id: `rock-${asteroids.length}`,
        type: KIND_ASTEROID,
        x: WORLD.starX + Math.cos(a) * r,
        y: WORLD.starY + Math.sin(a) * r,
        radius: range(random, 7, crystal ? 16 : 20),
        ore: crystal ? 0 : rangeInt(random, 1, 3),
        crystal: crystal ? rangeInt(random, 1, 2) : 0,
        drift: range(random, 0, Math.PI * 2),
        driftSpeed: range(random, 2, 9),
        spin: range(random, -0.4, 0.4),
        seed: rangeInt(random, 0, 9999),
        mined: false,
      });
    }
  };
  belt(1600, 46, 1480, 1720, 0.08);
  belt(2950, 54, 2780, 3120, 0.3);

  const anomalies = [
    {
      id: 'anomaly-whisper', type: KIND_ANOMALY, name: 'Whisper Signal',
      x: WORLD.starX - 900, y: WORLD.starY - 1500, radius: 22,
      blurb: 'A repeating signal in no known language. It counts down from nine.',
      scanned: false,
    },
    {
      id: 'anomaly-garden', type: KIND_ANOMALY, name: 'Drifting Garden',
      x: WORLD.starX + 2600, y: WORLD.starY + 900, radius: 22,
      blurb: 'A seed vault, adrift for a century, still warm inside.',
      scanned: false,
    },
  ];

  const derelict = {
    id: 'derelict', type: KIND_DERELICT, name: 'Derelict "Long Night"',
    x: WORLD.starX - 2700, y: WORLD.starY - 2100, radius: 26,
    blurb: 'A colony ship, dark for forty years. Her log ends mid-sentence.',
    scanned: false,
  };

  // Background stars: three parallax layers, fixed to the world.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [260, 170, 90][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: range(random, 0, WORLD.width),
        y: range(random, 0, WORLD.height),
        layer,
        size: range(random, 0.6, 1.6 + layer * 0.5),
        twinkle: range(random, 0, Math.PI * 2),
        color: pick(random, ['#ffffff', '#cfe4ff', '#ffe9c4', '#ffb3a0']),
      });
    }
  }

  // Nebula blobs for colour: big soft radial gradients.
  const nebulae = [];
  for (let i = 0; i < 7; i += 1) {
    nebulae.push({
      x: range(random, 400, WORLD.width - 400),
      y: range(random, 400, WORLD.height - 400),
      radius: range(random, 500, 1100),
      color: pick(random, ['#1d3a6e', '#4a235e', '#173f3a', '#5e2a1e']),
      alpha: range(random, 0.10, 0.22),
    });
  }

  return { planets, stations, asteroids, anomalies, derelict, stars, nebulae };
}

/** Move planets along their orbits and drift asteroids by `dt` seconds. */
export function advanceGalaxy(galaxy, dt) {
  for (const planet of galaxy.planets) {
    planet.angle += planet.speed * dt;
    planet.x = WORLD.starX + Math.cos(planet.angle) * planet.orbit;
    planet.y = WORLD.starY + Math.sin(planet.angle) * planet.orbit;
  }
  for (const rock of galaxy.asteroids) {
    rock.x += Math.cos(rock.drift) * rock.driftSpeed * dt;
    rock.y += Math.sin(rock.drift) * rock.driftSpeed * dt;
    // Keep rocks inside the world; bounce softly off the edge.
    if (rock.x < 60 || rock.x > WORLD.width - 60) rock.drift = Math.PI - rock.drift;
    if (rock.y < 60 || rock.y > WORLD.height - 60) rock.drift = -rock.drift;
  }
}
