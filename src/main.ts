import './style.css';
import { SoundEngine } from './game/audio';
import { BattleSimulation } from './game/simulation';
import { HudController } from './game/ui';

const canvas = document.getElementById('battle-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const sound = new SoundEngine();
const sim = new BattleSimulation(sound);
const hud = new HudController(sim, sound);

let dpr = Math.min(2, window.devicePixelRatio || 1);
let brushRadius = 28;

// Pointer state
let pointerX = -999;
let pointerY = -999;
let pointerInside = false;
let activeButton: number | null = null; // 0 = left paint, 2 = right erase
let lastPaintX = 0;
let lastPaintY = 0;

function resizeCanvas(): void {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  sim.resize(w, h);
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

function applyStrokeStep(x: number, y: number, isFirst: boolean): void {
  if (activeButton === 2) {
    sim.eraseAt(x, y, brushRadius);
  } else if (activeButton === 0) {
    sim.paintAt(x, y, hud.selectedTool, brushRadius, isFirst);
  }
}

function handleDragTo(x: number, y: number): void {
  const dx = x - lastPaintX;
  const dy = y - lastPaintY;
  const dist = Math.hypot(dx, dy);
  const stepDist = Math.max(8, brushRadius * 0.42);
  if (dist < stepDist) return;

  const steps = Math.min(12, Math.floor(dist / stepDist));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    applyStrokeStep(lastPaintX + dx * t, lastPaintY + dy * t, false);
  }
  lastPaintX = x;
  lastPaintY = y;
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (e.button !== 0 && e.button !== 2) return;
  canvas.setPointerCapture(e.pointerId);
  pointerX = e.clientX;
  pointerY = e.clientY;
  pointerInside = true;
  activeButton = e.button;
  lastPaintX = e.clientX;
  lastPaintY = e.clientY;
  applyStrokeStep(e.clientX, e.clientY, true);
});

canvas.addEventListener('pointermove', (e) => {
  pointerX = e.clientX;
  pointerY = e.clientY;
  pointerInside = true;
  if (activeButton !== null) {
    handleDragTo(e.clientX, e.clientY);
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (activeButton !== null) {
    activeButton = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  }
});

canvas.addEventListener('pointercancel', () => {
  activeButton = null;
});

canvas.addEventListener('pointerleave', () => {
  pointerInside = false;
});

window.addEventListener(
  'wheel',
  (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('#unit-counter') || target.closest('.help-popover')) return;
    const delta = e.deltaY > 0 ? -4 : 4;
    brushRadius = Math.max(10, Math.min(96, brushRadius + delta));
    hud.showBrushToast(brushRadius);
  },
  { passive: true }
);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    sound.unlock();
    hud.togglePause();
  } else if (e.key === 'c' || e.key === 'C') {
    sound.unlock();
    sim.clear();
  } else if (e.key === 'm' || e.key === 'M') {
    sound.toggleMute();
    hud.syncButtons();
  } else if (e.key === 'Tab') {
    e.preventDefault();
    hud.togglePalette();
  } else if (e.key === '[') {
    brushRadius = Math.max(10, brushRadius - 5);
    hud.showBrushToast(brushRadius);
  } else if (e.key === ']') {
    brushRadius = Math.min(96, brushRadius + 5);
    hud.showBrushToast(brushRadius);
  }
});

function drawBrushCursor(): void {
  if (!pointerInside || pointerX < 0) return;

  ctx.save();
  if (activeButton === 2) {
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
    ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
    ctx.setLineDash([5, 4]);
  } else if (sim.teamBattleMode) {
    const isRed = pointerX < sim.width * 0.5;
    ctx.strokeStyle = isRed ? 'rgba(220, 38, 38, 0.65)' : 'rgba(37, 99, 235, 0.65)';
    ctx.fillStyle = isRed ? 'rgba(239, 68, 68, 0.05)' : 'rgba(59, 130, 246, 0.05)';
  } else {
    ctx.strokeStyle = 'rgba(17, 24, 39, 0.45)';
    ctx.fillStyle = 'rgba(17, 24, 39, 0.03)';
  }

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(pointerX, pointerY, brushRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Center crosshair dot
  ctx.setLineDash([]);
  ctx.fillStyle = activeButton === 2 ? '#dc2626' : '#111827';
  ctx.beginPath();
  ctx.arc(pointerX, pointerY, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

let lastTime = performance.now();
let lastHudUpdate = 0;

function loop(now: number): void {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  sim.step(dt);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sim.render(ctx);
  drawBrushCursor();
  ctx.restore();

  if (now - lastHudUpdate > 110) {
    lastHudUpdate = now;
    hud.updateCounter();
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
