// Starlight Voyager — tuning constants. One place for every number the
// designers argue about: ship handling, fuel economy, scan range, prices.
export const WORLD = {
  width: 7200,
  height: 7200,
  starX: 3600,
  starY: 3600,
};

export const SHIP = {
  radius: 14,
  thrust: 260,          // px/s^2 of acceleration
  maxSpeed: 320,        // px/s before engine upgrades
  drag: 0.35,           // 1/s velocity damping (drift, not a hard stop)
  brake: 420,           // px/s^2 when braking
  turnRate: 0,          // arcade thrust: no rotation, WASD steers directly
  hullMax: 100,
  fuelMax: 100,
  fuelPerThrust: 2.6,   // fuel per second of full thrust
  fuelPerScan: 1.5,
  scanCooldown: 1.2,
  scanRange: 520,       // base scan radius in px
  cargoBase: 12,
  scoopRate: 6,         // fuel per second scooped at a gas giant
};

export const ECONOMY = {
  orePrice: 6,          // credits per unit of ore sold
  crystalPrice: 22,
  fuelPrice: 2,         // credits per unit of fuel bought
  repairPrice: 1,       // credits per hull point repaired
  startCredits: 40,
  startFuel: 78,
};

export const UPGRADES = {
  engine: [
    { name: 'Ion Thrusters Mk II', cost: 60, desc: '+25% top speed, +20% thrust' },
    { name: 'Ion Thrusters Mk III', cost: 150, desc: '+25% top speed, +20% thrust' },
  ],
  cargo: [
    { name: 'Cargo Rack', cost: 50, desc: '+10 cargo slots' },
    { name: 'Cargo Hold', cost: 120, desc: '+14 cargo slots' },
  ],
  scanner: [
    { name: 'Deep Scanner', cost: 70, desc: '+45% scan range' },
    { name: 'Survey Array', cost: 160, desc: '+45% scan range, scans show yields' },
  ],
  shield: [
    { name: 'Ablative Shielding', cost: 80, desc: '-35% collision damage' },
    { name: 'Deflector Field', cost: 170, desc: '-35% collision damage, slow hull regen' },
  ],
};

export const MISSIONS = [
  {
    id: 'survey',
    title: 'First Survey',
    brief: 'Scan 3 planets with your scanner (hold E near a planet).',
    target: 3,
  },
  {
    id: 'ore-run',
    title: 'Ore Run',
    brief: 'Mine 10 ore from asteroids and sell it at Meridian Station.',
    target: 10,
  },
  {
    id: 'derelict',
    title: 'The Derelict',
    brief: 'Something old is drifting in the outer belt. Scan the derelict ship.',
    target: 1,
  },
  {
    id: 'crystals',
    title: 'Crystal Harvest',
    brief: 'Collect 5 void crystals from the Ember Belt asteroids.',
    target: 5,
  },
  {
    id: 'beacon',
    title: 'Light the Beacon',
    brief: 'Reach Ember, the far ember-world, and plant the survey beacon (press F).',
    target: 1,
  },
];

export const STEP = 1 / 60;
export const SAVE_KEY = 'starlight-voyager-save-v1';
