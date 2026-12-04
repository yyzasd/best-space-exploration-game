// Starlight Voyager — the game loop: screens, input wiring, the fixed-step
// simulation and the frame. Also the ?shot= hook the screenshot scenes use.
import { STEP, WORLD } from './config.js';
import { attachInput, createInput, setAutopilot, thrustVector, wasPressed } from './input.js';
import { createAudio, playCoin, playDock, playHit, playMine, playScan, playThrust, playWin } from './audio.js';
import { hasSave, loadGame, saveGame } from './save.js';
import { draw, cameraFor } from './render.js';
import {
  SCREEN_DOCKED, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
  buyFuel, buyUpgrade, createWorld, dock, mine, plantBeacon, repair,
  scan, sellCargo, step, undock, currentMission,
} from './world.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') ?? NaN);
const seed = Number.isFinite(seedParam) ? seedParam : 20261204;

const world = createWorld(seed);
const input = createInput();
const audio = createAudio();
attachInput(input, canvas);

let paused = false;
let helpOpen = false;
let mapOpen = false;
let lastHull = world.ship.hull;
let lastCredits = world.credits;

function resize() {
  const ratio = window.devicePixelRatio ?? 1;
  canvas.width = Math.floor(window.innerWidth * ratio);
  canvas.height = Math.floor(window.innerHeight * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function announce(text) {
  status.textContent = text;
}

function startGame() {
  world.screen = SCREEN_PLAY;
  announce('Launched. Fly with WASD, scan with E.');
}

function restart() {
  const fresh = createWorld(seed);
  Object.assign(world, fresh);
  world.best = Math.max(world.best, fresh.best);
  paused = false;
  helpOpen = false;
  mapOpen = false;
  lastHull = world.ship.hull;
  lastCredits = world.credits;
  startGame();
}

// Screenshot scenes: stage a real played-forward state, then render it once.
// No game loop starts in this mode, so the frame is exactly the staged one.
if (shotName) {
  const staged = stageShot(shotName, world);
  world.screen = staged.screen;
  world.best = staged.best;
  resize();
  draw(ctx, world, window.innerWidth, window.innerHeight, staged.time, {});
  document.title = `Starlight Voyager — ${shotName}`;
  window.__shotDone = true;
}

function handleKeys() {
  if (wasPressed(input, 'Enter')) {
    if (world.screen === SCREEN_TITLE) startGame();
    return;
  }
  if (wasPressed(input, 'KeyR')) {
    if (world.screen === SCREEN_OVER || world.screen === SCREEN_WIN || world.screen === SCREEN_TITLE) restart();
    return;
  }
  if (wasPressed(input, 'KeyH')) {
    helpOpen = !helpOpen;
    return;
  }
  if (wasPressed(input, 'KeyM')) {
    if (world.screen === SCREEN_PLAY) mapOpen = !mapOpen;
    return;
  }
  if (wasPressed(input, 'KeyP')) {
    if (world.screen === SCREEN_PLAY) paused = !paused;
    return;
  }
  if (wasPressed(input, 'KeyS')) {
    if (world.screen === SCREEN_PLAY && saveGame(world)) {
      world.log.unshift({ text: 'Progress saved.', kind: 'info', at: world.time });
    }
    return;
  }
  if (world.screen === SCREEN_PLAY) {
    if (wasPressed(input, 'KeyE')) {
      const found = scan(world);
      if (found) playScan(audio);
    }
    if (wasPressed(input, 'KeyG')) {
      const rock = mine(world);
      if (rock) playMine(audio);
    }
    if (wasPressed(input, 'KeyF')) {
      if (dock(world)) playDock(audio);
    }
    if (wasPressed(input, 'KeyB')) {
      if (plantBeacon(world)) playWin(audio);
    }
  }
  if (world.screen === SCREEN_DOCKED) {
    if (wasPressed(input, 'KeyF') || wasPressed(input, 'Escape')) {
      undock(world);
      return;
    }
    if (wasPressed(input, 'Digit1') || wasPressed(input, 'Numpad1')) {
      if (world.dockTab === 'trade') {
        if (sellCargo(world) > 0) playCoin(audio);
      } else if (buyUpgrade(world, 'engine')) playCoin(audio);
      return;
    }
    if (wasPressed(input, 'Digit2') || wasPressed(input, 'Numpad2')) {
      if (world.dockTab === 'trade') {
        if (buyFuel(world, 25)) playCoin(audio);
      } else if (buyUpgrade(world, 'cargo')) playCoin(audio);
      return;
    }
    if (wasPressed(input, 'Digit3') || wasPressed(input, 'Numpad3')) {
      if (world.dockTab === 'trade') {
        if (repair(world)) playCoin(audio);
      } else if (buyUpgrade(world, 'scanner')) playCoin(audio);
      return;
    }
    if (wasPressed(input, 'Digit4') || wasPressed(input, 'Numpad4')) {
      if (world.dockTab === 'upgrades' && buyUpgrade(world, 'shield')) playCoin(audio);
      return;
    }
    if (wasPressed(input, 'Tab')) {
      if (world.docked?.type === 'station') {
        world.dockTab = world.dockTab === 'trade' ? 'upgrades' : 'trade';
      }
      return;
    }
  }
}

function handleMouse() {
  if (input.mouse.down && world.screen === SCREEN_PLAY && !mapOpen && !helpOpen) {
    const camera = cameraFor(world, window.innerWidth, window.innerHeight);
    setAutopilot(input, input.mouse.x, input.mouse.y, camera);
    input.mouse.down = false;
  }
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleKeys();
  handleMouse();
  if (!paused && !helpOpen && !mapOpen && world.screen === SCREEN_PLAY) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const vec = thrustVector(input, world.ship, null);
      step(world, { ...vec, scan: false, mine: false, dock: false, beacon: false }, STEP);
      if (world.ship.thrusting && Math.random() < 0.3) playThrust(audio);
    }
  }
  // Sound cues on state changes.
  if (world.ship.hull < lastHull) playHit(audio);
  lastHull = world.ship.hull;
  if (world.credits > lastCredits) playCoin(audio);
  lastCredits = world.credits;
  const time = now / 1000;
  draw(ctx, world, window.innerWidth, window.innerHeight, time, {
    help: helpOpen,
    map: mapOpen,
    paused,
    autopilot: input.autopilot,
  });
}

// Offer to continue a saved run from the title screen: press L to load.
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyL' && world.screen === SCREEN_TITLE && hasSave()) {
    if (loadGame(world)) {
      world.screen = SCREEN_PLAY;
      announce('Save loaded. Welcome back, Voyager.');
    }
  }
});

// In screenshot mode the staged frame is already drawn; no loop starts.
if (!shotName) requestAnimationFrame(frame);
