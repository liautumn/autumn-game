import { Decal, Projectile, SpawnedUnitKind, TerrainItem, TerrainKind, ToolId, Unit } from './types';
import { UNIT_SPECS } from './catalog';

const OUTLINE = '#1e293b';

function teamTint(teamColor: 'red' | 'blue' | null, fallback: string): string {
  if (teamColor === 'red') return '#ef4444';
  if (teamColor === 'blue') return '#3b82f6';
  return fallback;
}

export function drawTerrainItem(ctx: CanvasRenderingContext2D, t: TerrainItem, time: number): void {
  ctx.save();
  ctx.translate(t.x, t.y);

  switch (t.kind) {
    case 'water': {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.58)';
      ctx.beginPath();
      ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
      ctx.fill();

      // Gentle animated ripple highlight
      const wave = Math.sin(time * 2.8 + t.id) * 2.5;
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wave * 0.4, -t.radius * 0.15, t.radius * 0.48, 0.2, 2.3);
      ctx.stroke();
      break;
    }

    case 'ice': {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
      ctx.beginPath();
      ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Glossy diagonal shine
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-t.radius * 0.4, -t.radius * 0.2);
      ctx.lineTo(-t.radius * 0.05, -t.radius * 0.52);
      ctx.moveTo(t.radius * 0.05, t.radius * 0.35);
      ctx.lineTo(t.radius * 0.42, -t.radius * 0.02);
      ctx.stroke();
      break;
    }

    case 'wall': {
      const r = t.radius;
      // Soft shadow
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      ctx.beginPath();
      ctx.roundRect(-r + 2, -r + 3, r * 2, r * 2, 5);
      ctx.fill();

      // Stone block
      ctx.fillStyle = '#94a3b8';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r, -r, r * 2, r * 2, 5);
      ctx.fill();
      ctx.stroke();

      // Brick lines
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-r + 2, 0);
      ctx.lineTo(r - 2, 0);
      ctx.moveTo(0, -r + 2);
      ctx.lineTo(0, 0);
      ctx.moveTo(-r * 0.35, 0);
      ctx.lineTo(-r * 0.35, r - 2);
      ctx.moveTo(r * 0.45, 0);
      ctx.lineTo(r * 0.45, r - 2);
      ctx.stroke();

      // Damage cracks
      if (t.hp < t.maxHp * 0.65) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-5, -6);
        ctx.lineTo(1, 0);
        ctx.lineTo(-2, 6);
        ctx.stroke();
      }
      break;
    }

    case 'mine': {
      // Mine body
      ctx.fillStyle = '#374151';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Prongs
      ctx.fillStyle = '#4b5563';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 7.5, Math.sin(a) * 7.5, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Blinking red LED
      const armed = t.timer <= 0;
      const blink = armed && Math.sin(time * 9 + t.id) > 0;
      ctx.fillStyle = blink ? '#ef4444' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'banana': {
      ctx.rotate((t.id % 7) * 0.6);
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.beginPath();
      ctx.ellipse(1, 3, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Three splayed peels
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.quadraticCurveTo(9, 1, 7, 6);
      ctx.quadraticCurveTo(2, 3, 0, 1);
      ctx.quadraticCurveTo(-2, 5, -7, 6);
      ctx.quadraticCurveTo(-9, 1, 0, -6);
      ctx.fill();
      ctx.stroke();

      // Brown tip
      ctx.fillStyle = '#713f12';
      ctx.beginPath();
      ctx.arc(0, -6, 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'barrel': {
      if (t.tipped) {
        ctx.rotate(0.75);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(1, 9, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Barrel cylinder
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-8.5, -10, 17, 20, 4);
      ctx.fill();
      ctx.stroke();

      // Yellow hazard band
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-7.5, -3, 15, 5.5);

      // Top rim
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(0, -9, 7.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'tree': {
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(2, 12, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trunk
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-4, -2, 8, 15, 2);
      ctx.fill();
      ctx.stroke();

      // Leafy canopy
      const sway = Math.sin(time * 2 + t.id) * 0.8;
      ctx.translate(sway, 0);
      ctx.fillStyle = t.burnTimer && t.burnTimer > 0 ? '#ea580c' : '#22c55e';
      ctx.beginPath();
      ctx.arc(-7, -7, 10, 0, Math.PI * 2);
      ctx.arc(7, -7, 10, 0, Math.PI * 2);
      ctx.arc(0, -14, 11.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -9, 15.5, 0, Math.PI * 2);
      ctx.stroke();

      // Sniper peeking out!
      if (t.occupantId != null) {
        ctx.fillStyle = '#3f6212';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -8, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Goggles
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-3.5, -9, 3, 2);
        ctx.fillRect(1, -9, 3, 2);
        // Rifle barrel poking out
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(3, -6);
        ctx.lineTo(17, -6);
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

export function drawDecal(ctx: CanvasRenderingContext2D, d: Decal, time: number): void {
  ctx.save();
  ctx.translate(d.x, d.y);

  switch (d.kind) {
    case 'scorch': {
      const alpha = Math.min(0.45, (d.life / d.maxLife) * 0.45);
      ctx.fillStyle = `rgba(31, 41, 55, ${alpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'oil': {
      ctx.fillStyle = 'rgba(17, 24, 39, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius, d.radius * 0.78, (d.id % 5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(99, 102, 241, 0.16)';
      ctx.beginPath();
      ctx.ellipse(-d.radius * 0.25, -d.radius * 0.15, d.radius * 0.35, d.radius * 0.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'fire': {
      const flicker = 0.85 + Math.sin(time * 16 + d.id) * 0.15;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.65)';
      ctx.beginPath();
      ctx.arc(Math.sin(time * 12 + d.id) * 2, -2, d.radius * 0.52 * flicker, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'corpse': {
      const alpha = Math.min(0.75, d.life / 4);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.corpseColor ?? '#9ca3af';
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius * 0.85, d.radius * 0.5, (d.id % 6) * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Little X eye
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-2, -1.5);
      ctx.lineTo(1, 1.5);
      ctx.moveTo(1, -1.5);
      ctx.lineTo(-2, 1.5);
      ctx.stroke();
      break;
    }
    case 'anthill': {
      const r = d.radius;
      // Dirt mound
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 2, r, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner cone highlight
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(0, -1, r * 0.62, r * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dark entrance hole
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.ellipse(0, -2, Math.max(3, r * 0.24), Math.max(2, r * 0.16), 0, 0, Math.PI * 2);
      ctx.fill();

      // Team ring if team battle
      if (d.teamColor) {
        ctx.strokeStyle = d.teamColor === 'red' ? '#ef4444' : '#3b82f6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 2, r + 2.5, r * 0.72 + 2.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

export function drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile): void {
  ctx.save();
  if (p.z > 0) {
    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 3, p.radius * 0.9, p.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(p.x, p.y - p.z);
  const angle = Math.atan2(p.vy, p.vx);

  switch (p.kind) {
    case 'bullet': {
      ctx.rotate(angle);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-5, -1.5, 10, 3);
      break;
    }
    case 'sniper_bullet': {
      ctx.rotate(angle);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3, -1.5, 7, 3);
      break;
    }
    case 'arrow': {
      ctx.rotate(angle);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(4, -3);
      ctx.lineTo(4, 3);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shuriken': {
      ctx.rotate(p.life * 28);
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(2, -1.5);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'grenade': {
      ctx.fillStyle = '#166534';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(2, -3, 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'thrown_barrel': {
      ctx.rotate(p.life * 10);
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-8, -9, 16, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-7, -2.5, 14, 5);
      break;
    }
    case 'magic_bolt': {
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3e8ff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'polymorph_orb': {
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbcfe8';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case 'flame': {
      const t = 1 - p.life / p.maxLife;
      ctx.fillStyle = t < 0.4 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(239, 68, 68, 0.65)';
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * (0.7 + t * 0.9), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

export function drawUnit(ctx: CanvasRenderingContext2D, u: Unit, time: number): void {
  // Sniper inside tree is drawn by the tree
  if (u.inTreeId != null) return;

  ctx.save();
  ctx.translate(u.x, u.y);

  // Drop shadow
  const isFlying = u.kind === 'dragon';
  ctx.fillStyle = isFlying ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.12)';
  ctx.beginPath();
  ctx.ellipse(0, isFlying ? 18 : u.radius * 0.72, u.radius * 0.88, u.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Team ring underneath for clarity
  if (u.teamColor) {
    ctx.strokeStyle = u.teamColor === 'red' ? 'rgba(239, 68, 68, 0.7)' : 'rgba(59, 130, 246, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, u.radius * 0.68, u.radius * 0.95, u.radius * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Walking bob & slip spin
  const speed = Math.hypot(u.vx, u.vy);
  const bob = speed > 8 && !isFlying ? Math.sin(u.animTime * 12) * 1.6 : 0;
  const tilt = speed > 8 && !isFlying ? Math.sin(u.animTime * 12) * 0.08 : 0;

  ctx.translate(0, bob - (isFlying ? 10 + Math.sin(time * 5 + u.id) * 3 : 0));
  if (u.slipTimer > 0) {
    ctx.rotate(u.slipTimer * 14);
  } else {
    ctx.rotate(tilt);
  }

  // Flip left/right based on facing
  const flipX = Math.cos(u.facing) < 0 ? -1 : 1;
  ctx.save();
  ctx.scale(flipX, 1);

  if (u.isFrog) {
    drawFrogSprite(ctx, u.frogScale, u.teamColor, u.isZombie, u.swingTimer > 0);
  } else {
    drawKindSprite(ctx, u.kind, u, time);
  }

  // Carried barrel overhead (Ape / Giant)
  if (u.carryingBarrel) {
    ctx.save();
    ctx.translate(0, -u.radius - 7);
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-7, -8, 14, 16, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-6, -2, 12, 4);
    ctx.restore();
  }

  // Carried corpse (Ant)
  if (u.carryingCorpse) {
    ctx.fillStyle = '#9ca3af';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(4, -5, 4.5, 2.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Hit flash
  if (u.hitFlash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, u.hitFlash * 4)})`;
    ctx.beginPath();
    ctx.arc(0, 0, u.radius + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore(); // undo flipX

  // Status overlays (unflipped)
  if (u.burnTimer > 0) {
    const fl = 0.8 + Math.sin(time * 20 + u.id) * 0.2;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.72)';
    ctx.beginPath();
    ctx.arc(0, -u.radius * 0.3, u.radius * 0.55 * fl, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.beginPath();
    ctx.arc(0, -u.radius * 0.4, u.radius * 0.28 * fl, 0, Math.PI * 2);
    ctx.fill();
  }

  if (u.poisonTimer > 0) {
    ctx.fillStyle = '#84cc16';
    ctx.beginPath();
    ctx.arc(Math.sin(time * 6 + u.id) * 5, -u.radius - 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (u.blindTimer > 0 || u.slipTimer > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = u.blindTimer > 0 ? '#facc15' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 8, -u.radius - 6 + Math.sin(a) * 2.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Health bar when damaged
  if (u.hp < u.maxHp && u.hp > 0) {
    const w = Math.max(14, u.radius * 1.9);
    const h = 3;
    const y = -u.radius - 7;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-w / 2, y, w, h);
    const ratio = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(-w / 2, y, w * ratio, h);
  }

  ctx.restore();
}

function drawFrogSprite(
  ctx: CanvasRenderingContext2D,
  scale: number,
  teamColor: 'red' | 'blue' | null,
  isZombie: boolean,
  tongueOut: boolean
): void {
  ctx.save();
  ctx.scale(scale, scale);

  // Legs
  ctx.fillStyle = isZombie ? '#4d7c5b' : '#16a34a';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(-5, 5, 4.5, 2.8, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Body
  ctx.fillStyle = isZombie ? '#65a373' : '#22c55e';
  ctx.beginPath();
  ctx.ellipse(0, 1, 8.5, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Belly
  ctx.fillStyle = '#bbf7d0';
  ctx.beginPath();
  ctx.ellipse(2, 3, 5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pop-up eyes
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(3, -5, 3.2, 0, Math.PI * 2);
  ctx.arc(-1, -5, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isZombie ? '#dc2626' : '#111827';
  ctx.beginPath();
  ctx.arc(3.8, -5, 1.4, 0, Math.PI * 2);
  ctx.arc(-0.2, -5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  if (teamColor) {
    ctx.fillStyle = teamColor === 'red' ? '#ef4444' : '#3b82f6';
    ctx.fillRect(-4, -1, 7, 2);
  }

  if (tongueOut) {
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(7, 1);
    ctx.lineTo(18, -1);
    ctx.stroke();
  }

  ctx.restore();
}

function drawHumanoid(
  ctx: CanvasRenderingContext2D,
  bodyColor: string,
  headColor: string,
  r: number,
  isZombie: boolean
): void {
  const skin = isZombie ? '#86efac' : headColor;
  const torso = isZombie ? '#4d7c5b' : bodyColor;

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;

  // Torso
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.roundRect(-r * 0.58, -r * 0.2, r * 1.16, r * 1.05, 4);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -r * 0.55, r * 0.54, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eye
  ctx.fillStyle = isZombie ? '#ef4444' : '#111827';
  ctx.beginPath();
  ctx.arc(r * 0.22, -r * 0.58, 1.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawKindSprite(
  ctx: CanvasRenderingContext2D,
  kind: SpawnedUnitKind,
  u: Unit,
  time: number
): void {
  const r = u.radius;
  const swing = u.swingTimer > 0 ? Math.sin((u.swingTimer / 0.2) * Math.PI) : 0;

  switch (kind) {
    case 'soldier': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#4d7c0f'), '#fde68a', r, u.isZombie);
      // Helmet
      ctx.fillStyle = teamTint(u.teamColor, '#3f6212');
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -r * 0.62, r * 0.58, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Rifle
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-2 - swing * 2, 1);
      ctx.lineTo(13 - swing * 2, 1);
      ctx.stroke();
      break;
    }

    case 'flamethrower': {
      // Fuel tank on back
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-r * 0.95, -r * 0.35, 6, 11, 2);
      ctx.fill();
      ctx.stroke();

      drawHumanoid(ctx, teamTint(u.teamColor, '#7c2d12'), '#fed7aa', r, u.isZombie);
      // Mask visor
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(1, -r * 0.7, 5, 3);
      // Nozzle
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.lineTo(14, 1);
      ctx.stroke();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(15, 1, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sniper': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#365314'), '#fde68a', r, u.isZombie);
      // Camo cap
      ctx.fillStyle = '#14532d';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -r * 0.65, r * 0.56, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(2, -r * 0.68, 5, 2);
      // Long rifle + scope
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-4 - swing * 2, 1);
      ctx.lineTo(18 - swing * 2, 1);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(3, -3, 6, 2.5);
      break;
    }

    case 'roman': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#b91c1c'), '#fde68a', r, u.isZombie);
      // Centurion crest
      ctx.fillStyle = teamTint(u.teamColor, '#dc2626');
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, -r * 0.9, 5.5, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      // Gold helmet
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(0, -r * 0.6, r * 0.54, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      // Spear
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-3 + swing * 6, -2);
      ctx.lineTo(14 + swing * 6, -2);
      ctx.stroke();
      // Scutum Shield
      ctx.fillStyle = teamTint(u.teamColor, '#dc2626');
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(4, -5, 5, 13, 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'grenadier': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#047857'), '#fde68a', r, u.isZombie);
      // Helmet
      ctx.fillStyle = '#065f46';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -r * 0.62, r * 0.58, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      // Grenade in hand
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.arc(7 + swing * 4, -2 - swing * 4, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'archer': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#15803d'), '#fde68a', r, u.isZombie);
      // Hood
      ctx.fillStyle = teamTint(u.teamColor, '#166534');
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6, -r * 0.5);
      ctx.lineTo(-1, -r * 1.25);
      ctx.lineTo(5, -r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Curved bow
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(4, 0, 8, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      break;
    }

    case 'cavalry': {
      // Horse body
      ctx.fillStyle = u.isZombie ? '#65a373' : '#92400e';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(-1, 5, 12, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Horse head & neck
      ctx.beginPath();
      ctx.moveTo(6, 3);
      ctx.lineTo(13, -6);
      ctx.lineTo(17, -2);
      ctx.lineTo(11, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Rider
      ctx.save();
      ctx.translate(-2, -4);
      drawHumanoid(ctx, teamTint(u.teamColor, '#64748b'), '#fde68a', 7.5, u.isZombie);
      // Lance
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-2 + swing * 7, 1);
      ctx.lineTo(20 + swing * 7, 1);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'horse': {
      ctx.fillStyle = u.isZombie ? '#65a373' : '#a16207';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(-1, 3, 12, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Neck & head
      ctx.beginPath();
      ctx.moveTo(6, 1);
      ctx.lineTo(13, -8);
      ctx.lineTo(17, -4);
      ctx.lineTo(11, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Mane
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6, -1);
      ctx.lineTo(12, -8);
      ctx.stroke();
      break;
    }

    case 'ninja': {
      drawHumanoid(ctx, '#111827', '#1f2937', r, u.isZombie);
      // Headband
      ctx.fillStyle = teamTint(u.teamColor, '#ef4444');
      ctx.fillRect(-r * 0.54, -r * 0.72, r * 1.08, 3);
      // Katana
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(3, 2);
      ctx.lineTo(13, -8 + swing * 12);
      ctx.stroke();
      break;
    }

    case 'boar': {
      ctx.fillStyle = u.isZombie ? '#4d7c5b' : '#78350f';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(0, 1, r * 1.05, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Snout
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.ellipse(r * 0.95, 2, 3.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tusks
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r * 0.75, 4);
      ctx.lineTo(r * 1.25, -1);
      ctx.stroke();
      // Eye
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(r * 0.45, -2, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'rat': {
      ctx.fillStyle = u.isZombie ? '#65a373' : '#9ca3af';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.3;
      // Tail
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r, 1);
      ctx.quadraticCurveTo(-r - 5, -3, -r - 7, 2);
      ctx.stroke();
      // Body
      ctx.strokeStyle = OUTLINE;
      ctx.beginPath();
      ctx.ellipse(0, 1, r * 1.1, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Ear
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath();
      ctx.arc(1, -r * 0.55, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'ant':
    case 'soldier_ant': {
      const isSol = kind === 'soldier_ant';
      ctx.fillStyle = isSol ? '#991b1b' : '#7f1d1d';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.1;
      // Abdomen, thorax, head
      ctx.beginPath();
      ctx.ellipse(-r * 0.75, 0, r * 0.52, r * 0.38, 0, 0, Math.PI * 2);
      ctx.ellipse(0, 0, r * 0.36, r * 0.28, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.65, 0, r * 0.42, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Mandibles for soldier ant
      if (isSol) {
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(r * 0.95, -2);
        ctx.lineTo(r * 1.45, -4);
        ctx.moveTo(r * 0.95, 2);
        ctx.lineTo(r * 1.45, 4);
        ctx.stroke();
      }
      break;
    }

    case 'ape': {
      ctx.fillStyle = u.isZombie ? '#4d7c5b' : '#3f2e26';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      // Broad shoulders & body
      ctx.beginPath();
      ctx.ellipse(0, 1, r * 0.85, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Chest patch
      ctx.fillStyle = '#785a4a';
      ctx.beginPath();
      ctx.ellipse(2, 3, r * 0.45, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head
      ctx.fillStyle = u.isZombie ? '#65a373' : '#291d18';
      ctx.beginPath();
      ctx.arc(2, -r * 0.62, r * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Face
      ctx.fillStyle = '#a88977';
      ctx.beginPath();
      ctx.arc(4, -r * 0.56, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      // Fists
      ctx.fillStyle = '#291d18';
      ctx.beginPath();
      ctx.arc(r * 0.72 + swing * 5, 4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'alligator': {
      ctx.fillStyle = u.isZombie ? '#4d7c5b' : '#15803d';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.7;
      // Tail + Body + Snout
      ctx.beginPath();
      ctx.ellipse(-2, 1, r * 1.25, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Snout
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.roundRect(r * 0.45, -3, r * 0.85, 7, 3);
      ctx.fill();
      ctx.stroke();
      // Eye ridge
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(r * 0.45, -4, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'piranha': {
      ctx.fillStyle = u.isZombie ? '#65a373' : '#dc2626';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, 0);
      ctx.lineTo(-r * 1.35, -4);
      ctx.lineTo(-r * 1.35, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Body
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.9, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Jaw teeth
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(r * 0.45, 0, 3, 2);
      break;
    }

    case 'snake': {
      const wave = Math.sin(time * 10 + u.id) * 3;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, wave);
      ctx.quadraticCurveTo(-r * 0.3, -wave, r * 0.7, 0);
      ctx.stroke();

      ctx.strokeStyle = u.isZombie ? '#4d7c5b' : '#84cc16';
      ctx.lineWidth = 4.6;
      ctx.stroke();

      // Forked tongue
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.8, 0);
      ctx.lineTo(r * 1.4, 0);
      ctx.stroke();
      break;
    }

    case 'cheetah': {
      ctx.fillStyle = u.isZombie ? '#65a373' : '#f59e0b';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      // Sleek body
      ctx.beginPath();
      ctx.ellipse(0, 1, r * 1.12, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.beginPath();
      ctx.arc(r * 0.85, -3, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Spots
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.arc(-3, 0, 1.5, 0, Math.PI * 2);
      ctx.arc(2, -1, 1.5, 0, Math.PI * 2);
      ctx.arc(-6, 2, 1.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'zombie': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#3f6212'), '#86efac', r, true);
      // Outstretched zombie arms
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(2, -1);
      ctx.lineTo(r + 3, -2);
      ctx.stroke();
      break;
    }

    case 'slime': {
      const squish = 1 + Math.sin(time * 7 + u.id) * 0.08;
      ctx.save();
      ctx.scale(squish, 2 - squish);
      ctx.fillStyle = u.isZombie ? 'rgba(77, 124, 91, 0.88)' : 'rgba(16, 185, 129, 0.84)';
      ctx.strokeStyle = '#065f46';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 2, r, Math.PI, 0);
      ctx.quadraticCurveTo(r, r * 0.65, 0, r * 0.65);
      ctx.quadraticCurveTo(-r, r * 0.65, -r, 2);
      ctx.fill();
      ctx.stroke();
      // Cute derpy eyes
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(r * 0.28, -r * 0.15, 1.7, 0, Math.PI * 2);
      ctx.arc(-r * 0.15, -r * 0.15, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'mage': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#7c3aed'), '#fde68a', r, u.isZombie);
      // Wizard Hat
      ctx.fillStyle = teamTint(u.teamColor, '#6d28d9');
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, -r * 0.72);
      ctx.lineTo(0, -r * 1.8);
      ctx.lineTo(r * 0.85, -r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Staff + glowing orb
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(6, 8);
      ctx.lineTo(8, -10);
      ctx.stroke();
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(8, -11, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'giant': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#b45309'), '#fdba74', r, u.isZombie);
      // Blindfold if blinded by archer
      if (u.blindTimer > 0) {
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-r * 0.55, -r * 0.7, r * 1.1, 5);
      }
      // Giant wooden club
      ctx.save();
      ctx.translate(r * 0.65, 2);
      ctx.rotate(-0.4 + swing * 1.5);
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(14, -18);
      ctx.lineTo(20, -14);
      ctx.lineTo(3, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'dragon': {
      const flap = Math.sin(time * 9 + u.id) * 10;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;

      // Wings
      ctx.fillStyle = u.isZombie ? '#4d7c5b' : '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(-22, -18 + flap);
      ctx.lineTo(-8, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tail
      ctx.fillStyle = u.isZombie ? '#65a373' : '#dc2626';
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, 4);
      ctx.lineTo(-r * 1.45, 9);
      ctx.lineTo(-r * 0.6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Body
      ctx.beginPath();
      ctx.ellipse(0, 2, r * 0.85, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Head & Horns
      ctx.beginPath();
      ctx.ellipse(r * 0.78, -5, r * 0.45, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(r * 0.9, -6, 2.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'necromancer': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#4c1d95'), '#cbd5e1', r, u.isZombie);
      // Hood
      ctx.fillStyle = '#3b0764';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -r * 0.6, r * 0.62, Math.PI * 0.85, Math.PI * 0.15);
      ctx.fill();
      ctx.stroke();
      // Skull staff
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(6, 9);
      ctx.lineTo(8, -10);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(8, -11, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'skeleton': {
      drawHumanoid(ctx, teamTint(u.teamColor, '#e2e8f0'), '#f8fafc', r, false);
      // Sword
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(4, 2);
      ctx.lineTo(12, -5 + swing * 10);
      ctx.stroke();
      break;
    }

    case 'frog': {
      drawFrogSprite(ctx, u.frogScale, u.teamColor, u.isZombie, u.swingTimer > 0);
      break;
    }
  }
}

const iconCache = new Map<ToolId, HTMLCanvasElement>();

export function getPaletteIconCanvas(id: ToolId): HTMLCanvasElement {
  const existing = iconCache.get(id);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  const size = 68;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(size / 2, size / 2 + 2);

  if (
    id === 'wall' ||
    id === 'water' ||
    id === 'ice' ||
    id === 'mine' ||
    id === 'banana' ||
    id === 'barrel' ||
    id === 'tree'
  ) {
    const scale = id === 'mine' || id === 'banana' || id === 'barrel' ? 1.55 : id === 'tree' ? 1.15 : 1.0;
    ctx.scale(scale, scale);
    const dummy: TerrainItem = {
      id: 1,
      kind: id as TerrainKind,
      x: 0,
      y: 0,
      radius: id === 'water' || id === 'ice' ? 18 : id === 'wall' ? 14 : 12,
      hp: 100,
      maxHp: 100,
      timer: 0,
    };
    if (id === 'tree') ctx.translate(0, 5);
    drawTerrainItem(ctx, dummy, 0.5);
  } else {
    const spec = UNIT_SPECS[id];
    const targetScale = id === 'giant' || id === 'dragon' ? 0.78 : id === 'ant' || id === 'rat' ? 2.2 : 1.35;
    ctx.scale(targetScale, targetScale);
    if (id === 'dragon') ctx.translate(0, 9);
    const dummy: Unit = {
      id: 1,
      kind: id,
      baseKind: id,
      faction: 'preview',
      teamColor: null,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      hp: spec.hp,
      maxHp: spec.hp,
      radius: spec.radius,
      facing: 0,
      attackTimer: 0,
      animTime: 0,
      hitFlash: 0,
      burnTimer: 0,
      poisonTimer: 0,
      slipTimer: 0,
      blindTimer: 0,
      isZombie: id === 'zombie',
      isFrog: false,
      frogScale: 1,
      slimeGen: 0,
      inTreeId: null,
      carryingBarrel: false,
      carryingCorpse: false,
      mountId: null,
      riderId: null,
      swingTimer: 0,
      targetId: null,
      retargetTimer: 0,
    };
    drawUnit(ctx, dummy, 0.25);
  }

  iconCache.set(id, canvas);
  return canvas;
}
