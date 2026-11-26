import { SoundEngine } from './audio';
import { TERRAIN_SPECS, UNIT_SPECS } from './catalog';
import { drawDecal, drawProjectile, drawTerrainItem, drawUnit } from './sprites';
import { SpatialHashGrid } from './spatial';
import {
  Decal,
  PaintableUnitKind,
  Particle,
  Projectile,
  SpawnedUnitKind,
  TerrainItem,
  TerrainKind,
  ToolId,
  Unit,
} from './types';

const MAX_UNITS = 2200;
const MAX_TERRAIN = 1600;
const MAX_DECALS = 900;
const MAX_PARTICLES = 900;

interface Snapshot {
  units: Unit[];
  terrain: TerrainItem[];
  decals: Decal[];
  nextId: number;
}

export interface HudStats {
  counts: Map<string, number>;
  redTotal: number;
  blueTotal: number;
}

export class BattleSimulation {
  width = 1200;
  height = 800;

  units: Unit[] = [];
  terrain: TerrainItem[] = [];
  projectiles: Projectile[] = [];
  decals: Decal[] = [];
  particles: Particle[] = [];

  paused = false;
  teamBattleMode = false;
  battleStarted = true; // In sandbox mode always true; in team battle starts false until START
  winner: 'red' | 'blue' | 'draw' | null = null;

  private nextId = 1;
  private time = 0;
  private unitGrid = new SpatialHashGrid<Unit>(56);
  private terrainGrid = new SpatialHashGrid<TerrainItem>(56);
  private queryUnitsBuf: Unit[] = [];
  private queryTerrainBuf: TerrainItem[] = [];
  private snapshot: Snapshot | null = null;
  private hadBothTeams = false;

  onStateChange?: () => void;
  onVictory?: (winner: 'red' | 'blue' | 'draw') => void;

  constructor(private sound: SoundEngine) {}

  resize(width: number, height: number): void {
    this.width = Math.max(320, width);
    this.height = Math.max(240, height);
  }

  clear(): void {
    this.units = [];
    this.terrain = [];
    this.projectiles = [];
    this.decals = [];
    this.particles = [];
    this.winner = null;
    this.hadBothTeams = false;
    this.snapshot = null;
    if (this.teamBattleMode) {
      this.battleStarted = false;
    }
    this.onStateChange?.();
  }

  setTeamBattleMode(enabled: boolean): void {
    this.teamBattleMode = enabled;
    this.clear();
    this.battleStarted = !enabled;
    this.onStateChange?.();
  }

  startTeamBattle(): void {
    if (!this.teamBattleMode || this.battleStarted) return;
    this.snapshot = {
      units: this.units.map((u) => ({ ...u })),
      terrain: this.terrain.map((t) => ({ ...t })),
      decals: this.decals.map((d) => ({ ...d })),
      nextId: this.nextId,
    };
    let hasRed = false;
    let hasBlue = false;
    for (const u of this.units) {
      if (u.teamColor === 'red') hasRed = true;
      if (u.teamColor === 'blue') hasBlue = true;
    }
    this.hadBothTeams = hasRed && hasBlue;
    this.winner = null;
    this.battleStarted = true;
    this.sound.play('start');
    this.onStateChange?.();
  }

  rematch(): void {
    if (!this.teamBattleMode || !this.snapshot) return;
    this.units = this.snapshot.units.map((u) => ({ ...u }));
    this.terrain = this.snapshot.terrain.map((t) => ({ ...t }));
    this.decals = this.snapshot.decals.map((d) => ({ ...d }));
    this.projectiles = [];
    this.particles = [];
    this.nextId = this.snapshot.nextId;
    this.winner = null;
    this.battleStarted = false;
    this.onStateChange?.();
  }

  resetTeamBattle(): void {
    this.clear();
  }

  paintAt(x: number, y: number, tool: ToolId, brushRadius: number, isFirstTap: boolean): boolean {
    const specIsTerrain =
      tool === 'wall' ||
      tool === 'water' ||
      tool === 'ice' ||
      tool === 'mine' ||
      tool === 'banana' ||
      tool === 'barrel' ||
      tool === 'tree';

    if (specIsTerrain) {
      return this.paintTerrain(x, y, tool as TerrainKind, brushRadius, isFirstTap);
    }
    return this.paintUnits(x, y, tool as PaintableUnitKind, brushRadius, isFirstTap);
  }

  private paintTerrain(
    x: number,
    y: number,
    kind: TerrainKind,
    brushRadius: number,
    isFirstTap: boolean
  ): boolean {
    if (this.terrain.length >= MAX_TERRAIN) return false;
    const spec = TERRAIN_SPECS[kind];
    let spawned = false;

    const count = kind === 'water' || kind === 'ice' ? Math.max(1, Math.floor(brushRadius / 18)) : 1;
    for (let i = 0; i < count; i++) {
      if (this.terrain.length >= MAX_TERRAIN) break;
      const offsetR = isFirstTap && i === 0 ? 0 : Math.random() * Math.max(0, brushRadius - spec.radius * 0.4);
      const ang = Math.random() * Math.PI * 2;
      const px = Math.max(12, Math.min(this.width - 12, x + Math.cos(ang) * offsetR));
      const py = Math.max(12, Math.min(this.height - 12, y + Math.sin(ang) * offsetR));

      // Check spacing against same terrain kind (or walls/trees/barrels)
      let tooClose = false;
      const minDist = spec.spacing;
      for (let j = this.terrain.length - 1; j >= 0; j--) {
        const t = this.terrain[j];
        if (t.kind === kind || (kind !== 'water' && kind !== 'ice' && t.kind !== 'water' && t.kind !== 'ice')) {
          const dx = t.x - px;
          const dy = t.y - py;
          if (dx * dx + dy * dy < minDist * minDist) {
            tooClose = true;
            break;
          }
        }
      }
      if (tooClose) continue;

      this.terrain.push({
        id: this.nextId++,
        kind,
        x: px,
        y: py,
        radius: spec.radius,
        hp: spec.hp,
        maxHp: spec.hp,
        timer: kind === 'mine' ? 0.35 : kind === 'banana' ? 2 : 0,
        tipped: false,
        occupantId: null,
        burnTimer: 0,
      });
      spawned = true;
    }

    if (spawned) {
      this.sound.play('paint');
    }
    return spawned;
  }

  private paintUnits(
    x: number,
    y: number,
    kind: PaintableUnitKind,
    brushRadius: number,
    isFirstTap: boolean
  ): boolean {
    if (this.units.length >= MAX_UNITS) return false;
    const spec = UNIT_SPECS[kind];

    // If team battle has not started, clamp units to their side
    const side: 'red' | 'blue' | null = this.teamBattleMode
      ? x < this.width * 0.5
        ? 'red'
        : 'blue'
      : null;

    const areaCount = Math.max(1, Math.round((brushRadius * brushRadius) / Math.max(220, spec.radius * spec.radius * 6.5)));
    const maxPerStep = isFirstTap ? Math.min(6, areaCount) : Math.min(4, areaCount);
    let spawned = false;

    for (let i = 0; i < maxPerStep; i++) {
      if (this.units.length >= MAX_UNITS) break;
      const r = isFirstTap && i === 0 ? 0 : Math.sqrt(Math.random()) * Math.max(0, brushRadius - spec.radius * 0.5);
      const a = Math.random() * Math.PI * 2;
      let px = x + Math.cos(a) * r;
      let py = y + Math.sin(a) * r;
      px = Math.max(14, Math.min(this.width - 14, px));
      py = Math.max(14, Math.min(this.height - 14, py));

      if (this.teamBattleMode && !this.battleStarted && side) {
        const mid = this.width * 0.5;
        if (side === 'red') px = Math.min(px, mid - spec.radius - 6);
        else px = Math.max(px, mid + spec.radius + 6);
      }

      // Prevent stacking directly on same pixel
      let overlap = false;
      const minGap = spec.radius * 1.15;
      for (let j = this.units.length - 1; j >= Math.max(0, this.units.length - 40); j--) {
        const u = this.units[j];
        const dx = u.x - px;
        const dy = u.y - py;
        if (dx * dx + dy * dy < minGap * minGap) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;

      const unit = this.createUnit(kind, px, py, side);
      this.units.push(unit);
      spawned = true;
    }

    if (spawned) {
      this.sound.play('paint');
    }
    return spawned;
  }

  private createUnit(
    kind: SpawnedUnitKind,
    x: number,
    y: number,
    teamColor: 'red' | 'blue' | null
  ): Unit {
    const spec = UNIT_SPECS[kind];
    const factionKey =
      teamColor !== null
        ? teamColor
        : kind === 'soldier_ant'
          ? 'species:ant'
          : `species:${kind}`;

    return {
      id: this.nextId++,
      kind,
      baseKind: kind,
      faction: factionKey,
      teamColor,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: spec.hp,
      maxHp: spec.hp,
      radius: spec.radius,
      facing: teamColor === 'blue' ? Math.PI : 0,
      attackTimer: Math.random() * 0.2,
      animTime: Math.random() * 10,
      hitFlash: 0,
      burnTimer: 0,
      poisonTimer: 0,
      slipTimer: 0,
      blindTimer: 0,
      isZombie: kind === 'zombie',
      isFrog: kind === 'frog',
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
  }

  eraseAt(x: number, y: number, brushRadius: number): boolean {
    const r2 = brushRadius * brushRadius;
    let erased = false;

    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      const dx = u.x - x;
      const dy = u.y - y;
      if (dx * dx + dy * dy <= (brushRadius + u.radius) * (brushRadius + u.radius)) {
        if (u.inTreeId != null) {
          const tree = this.terrain.find((t) => t.id === u.inTreeId);
          if (tree) tree.occupantId = null;
        }
        this.units.splice(i, 1);
        erased = true;
      }
    }

    for (let i = this.terrain.length - 1; i >= 0; i--) {
      const t = this.terrain[i];
      const dx = t.x - x;
      const dy = t.y - y;
      if (dx * dx + dy * dy <= (brushRadius + t.radius * 0.8) * (brushRadius + t.radius * 0.8)) {
        if (t.occupantId != null) {
          const occ = this.units.find((u) => u.id === t.occupantId);
          if (occ) occ.inTreeId = null;
        }
        this.terrain.splice(i, 1);
        erased = true;
      }
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      const dx = d.x - x;
      const dy = d.y - y;
      if (dx * dx + dy * dy <= r2) {
        this.decals.splice(i, 1);
        erased = true;
      }
    }

    if (erased) {
      this.sound.play('erase');
    }
    return erased;
  }

  step(dt: number): void {
    if (this.paused) return;
    const clampedDt = Math.min(dt, 0.04);
    this.time += clampedDt;

    // Update particles even before team battle starts
    this.updateParticles(clampedDt);

    if (this.teamBattleMode && !this.battleStarted) {
      // Idle breathing animation only
      for (const u of this.units) {
        u.animTime += clampedDt * 0.5;
      }
      return;
    }

    // Rebuild spatial grids
    this.unitGrid.clear();
    for (const u of this.units) {
      this.unitGrid.insert(u);
    }
    this.terrainGrid.clear();
    for (const t of this.terrain) {
      this.terrainGrid.insert(t);
    }

    this.updateDecals(clampedDt);
    this.updateTerrain(clampedDt);
    this.updateUnits(clampedDt);
    this.updateProjectiles(clampedDt);

    // Check victory in Team Battle mode
    if (this.teamBattleMode && this.battleStarted && this.winner === null && this.hadBothTeams) {
      let redAlive = 0;
      let blueAlive = 0;
      for (const u of this.units) {
        if (u.teamColor === 'red') redAlive++;
        else if (u.teamColor === 'blue') blueAlive++;
      }
      if (redAlive === 0 || blueAlive === 0) {
        const w: 'red' | 'blue' | 'draw' =
          redAlive === 0 && blueAlive === 0 ? 'draw' : redAlive > 0 ? 'red' : 'blue';
        this.winner = w;
        this.sound.play('victory');
        this.onVictory?.(w);
      }
    }
  }

  private areEnemies(a: Unit, b: Unit): boolean {
    if (a.id === b.id) return false;
    if (a.faction === 'neutral' || b.faction === 'neutral') return false;
    return a.faction !== b.faction;
  }

  private updateDecals(dt: number): void {
    // Check ant colony formation & reproduction
    const antGroups = new Map<string, Unit[]>();
    for (const u of this.units) {
      if (u.baseKind === 'ant' && !u.isZombie && !u.isFrog) {
        let list = antGroups.get(u.faction);
        if (!list) {
          list = [];
          antGroups.set(u.faction, list);
        }
        list.push(u);
      }
    }

    for (const [faction, ants] of antGroups.entries()) {
      if (ants.length < 3) continue;
      // Check if an anthill exists for this faction
      let hasHill = false;
      for (const d of this.decals) {
        if (d.kind === 'anthill' && d.faction === faction) {
          hasHill = true;
          d.antCount = ants.length;
          break;
        }
      }
      if (!hasHill && this.decals.length < MAX_DECALS) {
        // Build anthill at centroid of first 3 ants
        const cx = (ants[0].x + ants[1].x + ants[2].x) / 3;
        const cy = (ants[0].y + ants[1].y + ants[2].y) / 3;
        this.decals.push({
          id: this.nextId++,
          kind: 'anthill',
          x: cx,
          y: cy,
          radius: 14,
          life: 99999,
          maxLife: 99999,
          faction,
          teamColor: ants[0].teamColor,
          food: 0,
          spawnTimer: 4.0,
          antCount: ants.length,
        });
      }
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      if (d.kind === 'anthill') {
        const pop = d.antCount ?? 0;
        const targetRadius = Math.min(34, 13 + pop * 0.22 + (d.food ?? 0) * 0.6);
        d.radius += (targetRadius - d.radius) * Math.min(1, dt * 2);

        d.spawnTimer = (d.spawnTimer ?? 4) - dt;
        if (d.spawnTimer <= 0 && this.units.length < MAX_UNITS - 10) {
          const interval = Math.max(1.4, 4.2 - (d.food ?? 0) * 0.15);
          d.spawnTimer = interval;
          if (pop > 0) {
            const spawnSoldier = (d.food ?? 0) >= 3 && Math.random() < 0.35;
            if (spawnSoldier) d.food = Math.max(0, (d.food ?? 0) - 2);
            const spawnedKind: SpawnedUnitKind = spawnSoldier ? 'soldier_ant' : 'ant';
            const ang = Math.random() * Math.PI * 2;
            const nu = this.createUnit(
              spawnedKind,
              d.x + Math.cos(ang) * (d.radius + 4),
              d.y + Math.sin(ang) * (d.radius + 4),
              d.teamColor ?? null
            );
            nu.faction = d.faction ?? 'species:ant';
            this.units.push(nu);
          }
        }
        continue;
      }

      d.life -= dt;
      if (d.kind === 'fire') {
        // Fire damages units & ignites nearby oil/trees
        this.unitGrid.queryRadius(d.x, d.y, d.radius + 10, this.queryUnitsBuf);
        for (const u of this.queryUnitsBuf) {
          if (u.kind === 'dragon') continue;
          const dist = Math.hypot(u.x - d.x, u.y - d.y);
          if (dist < d.radius + u.radius * 0.5) {
            u.burnTimer = Math.max(u.burnTimer, 2.2);
          }
        }
        if (Math.random() < dt * 8) {
          this.spawnParticle(
            d.x + (Math.random() - 0.5) * d.radius,
            d.y + (Math.random() - 0.5) * d.radius,
            (Math.random() - 0.5) * 20,
            -25 - Math.random() * 25,
            3 + Math.random() * 3,
            '#f97316',
            0.45
          );
        }
      }

      if (d.life <= 0) {
        this.decals.splice(i, 1);
      }
    }
  }

  private updateTerrain(dt: number): void {
    for (let i = this.terrain.length - 1; i >= 0; i--) {
      const t = this.terrain[i];
      if (t.timer > 0 && t.kind === 'mine') {
        t.timer -= dt;
      }
      if (t.burnTimer && t.burnTimer > 0) {
        t.burnTimer -= dt;
        t.hp -= 18 * dt;
        if (Math.random() < dt * 6) {
          this.spawnParticle(
            t.x + (Math.random() - 0.5) * 18,
            t.y - 8 + (Math.random() - 0.5) * 14,
            (Math.random() - 0.5) * 16,
            -30,
            3.5,
            '#fb923c',
            0.4
          );
        }
      }
      if (t.hp <= 0) {
        if (t.occupantId != null) {
          const occ = this.units.find((u) => u.id === t.occupantId);
          if (occ) occ.inTreeId = null;
        }
        if (t.kind === 'barrel') {
          this.explode(t.x, t.y, 76, 130, 'neutral', true);
        } else if (t.kind === 'mine') {
          this.explode(t.x, t.y, 68, 145, 'neutral', false);
        }
        this.terrain.splice(i, 1);
      }
    }
  }

  private updateUnits(dt: number): void {
    const unitById = new Map<number, Unit>();
    for (const u of this.units) unitById.set(u.id, u);

    for (let idx = 0; idx < this.units.length; idx++) {
      const u = this.units[idx];
      u.animTime += dt;
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
      if (u.swingTimer > 0) u.swingTimer = Math.max(0, u.swingTimer - dt);
      if (u.attackTimer > 0) u.attackTimer = Math.max(0, u.attackTimer - dt);
      if (u.blindTimer > 0) u.blindTimer = Math.max(0, u.blindTimer - dt);

      // Burn DOT
      if (u.burnTimer > 0) {
        u.burnTimer -= dt;
        u.hp -= 16 * dt;
        if (Math.random() < dt * 6) {
          this.spawnParticle(u.x, u.y - 4, (Math.random() - 0.5) * 18, -28, 3, '#f97316', 0.35);
        }
      }

      // Poison DOT
      if (u.poisonTimer > 0) {
        u.poisonTimer -= dt;
        u.hp -= 11 * dt;
      }

      // Mounted Ape rides on mount!
      if (u.mountId != null) {
        const mount = unitById.get(u.mountId);
        if (!mount || mount.hp <= 0) {
          u.mountId = null;
        } else {
          u.x = mount.x;
          u.y = mount.y - 6;
          u.facing = mount.facing;
          // Mounted Ape still attacks nearby enemies
          this.tryAttackOrSpecial(u, unitById, dt);
          continue;
        }
      }

      // Sniper inside tree
      if (u.inTreeId != null) {
        const tree = this.terrain.find((t) => t.id === u.inTreeId);
        if (!tree || tree.hp <= 0) {
          u.inTreeId = null;
        } else {
          u.x = tree.x;
          u.y = tree.y;
          u.vx = 0;
          u.vy = 0;
          this.tryAttackOrSpecial(u, unitById, dt);
          continue;
        }
      }

      // Check terrain effects underneath
      let inWater = false;
      let onIce = false;
      let inOil = false;
      const isFlying = u.kind === 'dragon';

      if (!isFlying) {
        this.terrainGrid.queryRadius(u.x, u.y, u.radius + 28, this.queryTerrainBuf);
        for (const t of this.queryTerrainBuf) {
          const dist = Math.hypot(u.x - t.x, u.y - t.y);
          if (t.kind === 'water' && dist < t.radius + u.radius * 0.4) {
            inWater = true;
            u.burnTimer = 0;
          } else if (t.kind === 'ice' && dist < t.radius + u.radius * 0.4) {
            onIce = true;
          } else if (t.kind === 'mine' && t.timer <= 0 && dist < t.radius + u.radius + 4) {
            t.hp = 0;
          } else if (t.kind === 'banana' && t.timer > 0 && u.slipTimer <= 0 && dist < t.radius + u.radius) {
            t.timer -= 1;
            u.slipTimer = 1.05;
            const slipAngle = u.facing + (Math.random() - 0.5) * 0.5;
            u.vx = Math.cos(slipAngle) * 190;
            u.vy = Math.sin(slipAngle) * 190;
            this.sound.play('slip');
            if (t.timer <= 0) t.hp = 0;
          } else if (t.kind === 'barrel' && !t.tipped && dist < t.radius + u.radius + 4) {
            if (u.kind === 'cavalry' || u.kind === 'giant') {
              t.tipped = true;
              this.spillOil(t.x, t.y);
            }
          } else if (t.kind === 'tree' && u.kind === 'sniper' && !u.isFrog && !u.isZombie && t.occupantId == null && dist < t.radius + u.radius + 8) {
            u.inTreeId = t.id;
            t.occupantId = u.id;
            this.spawnLeafPuff(t.x, t.y - 8);
          }
        }

        // Check oil puddles
        for (const d of this.decals) {
          if (d.kind === 'oil') {
            if (Math.hypot(u.x - d.x, u.y - d.y) < d.radius + u.radius * 0.5) {
              inOil = true;
              break;
            }
          }
        }
      }

      // Piranha dry-out outside water
      if (u.kind === 'piranha' && !u.isFrog && !inWater) {
        u.hp -= 4.5 * dt;
      }

      // Slipping physics
      if (u.slipTimer > 0) {
        u.slipTimer -= dt;
        u.x += u.vx * dt;
        u.y += u.vy * dt;
        u.vx *= Math.pow(0.25, dt);
        u.vy *= Math.pow(0.25, dt);
        this.clampBounds(u);
        continue;
      }

      // Special AI behaviors (Ant corpse carrying, Ape barrel pickup / horse mount)
      let overrideMoveX: number | null = null;
      let overrideMoveY: number | null = null;

      // Ant corpse harvesting
      if (u.baseKind === 'ant' && !u.isFrog && !u.isZombie) {
        const hill = this.decals.find((d) => d.kind === 'anthill' && d.faction === u.faction);
        if (hill) {
          if (u.carryingCorpse) {
            overrideMoveX = hill.x;
            overrideMoveY = hill.y;
            if (Math.hypot(u.x - hill.x, u.y - hill.y) < hill.radius + 6) {
              u.carryingCorpse = false;
              hill.food = (hill.food ?? 0) + 1;
            }
          } else {
            // Look for unclaimed corpse nearby
            let bestCorpse: Decal | null = null;
            let bestD = 180;
            for (const d of this.decals) {
              if (d.kind === 'corpse' && (d.claimedByAntId == null || d.claimedByAntId === u.id)) {
                const dist = Math.hypot(d.x - u.x, d.y - u.y);
                if (dist < bestD) {
                  bestD = dist;
                  bestCorpse = d;
                }
              }
            }
            if (bestCorpse) {
              bestCorpse.claimedByAntId = u.id;
              overrideMoveX = bestCorpse.x;
              overrideMoveY = bestCorpse.y;
              if (bestD < u.radius + 10) {
                u.carryingCorpse = true;
                const idxC = this.decals.indexOf(bestCorpse);
                if (idxC >= 0) this.decals.splice(idxC, 1);
              }
            }
          }
        }
      }

      // Ape & Giant Barrel pickup
      if ((u.kind === 'ape' || u.kind === 'giant') && !u.isFrog && !u.carryingBarrel && u.riderId == null) {
        let nearestBarrel: TerrainItem | null = null;
        let bDist = 90;
        for (const t of this.terrain) {
          if (t.kind === 'barrel' && !t.tipped) {
            const d = Math.hypot(t.x - u.x, t.y - u.y);
            if (d < bDist) {
              bDist = d;
              nearestBarrel = t;
            }
          }
        }
        if (nearestBarrel) {
          if (bDist < u.radius + 16) {
            u.carryingBarrel = true;
            const ti = this.terrain.indexOf(nearestBarrel);
            if (ti >= 0) this.terrain.splice(ti, 1);
          } else {
            overrideMoveX = nearestBarrel.x;
            overrideMoveY = nearestBarrel.y;
          }
        }
      }

      // Ape mounts riderless Horse or Giant Frog!
      if (u.kind === 'ape' && !u.isFrog && !u.isZombie && u.mountId == null && !u.carryingBarrel) {
        let bestMount: Unit | null = null;
        let mDist = 95;
        for (const other of this.units) {
          if (
            other.riderId == null &&
            ((other.kind === 'horse' && other.faction === 'neutral') ||
              (other.isFrog && other.frogScale >= 1.8 && other.faction === u.faction))
          ) {
            const d = Math.hypot(other.x - u.x, other.y - u.y);
            if (d < mDist) {
              mDist = d;
              bestMount = other;
            }
          }
        }
        if (bestMount) {
          if (mDist < u.radius + bestMount.radius + 6) {
            u.mountId = bestMount.id;
            bestMount.riderId = u.id;
            bestMount.faction = u.faction;
            bestMount.teamColor = u.teamColor;
          } else {
            overrideMoveX = bestMount.x;
            overrideMoveY = bestMount.y;
          }
        }
      }

      // Find nearest enemy target
      const target = this.findNearestEnemy(u, unitById, dt);

      // Movement calculation
      const spec = UNIT_SPECS[u.kind];
      let baseSpeed = spec.speed;
      if (u.isFrog) {
        baseSpeed = 76 + u.frogScale * 10;
      }
      if (u.kind === 'boar' && u.burnTimer > 0) {
        baseSpeed *= 1.45;
      }
      if (inWater) {
        if (u.kind === 'piranha') baseSpeed = 148;
        else if (u.kind === 'alligator') baseSpeed = 136;
        else baseSpeed *= 0.52;
      } else if (u.kind === 'piranha' && !u.isFrog) {
        baseSpeed = 24;
      }
      if (inOil) baseSpeed *= 0.65;
      if (onIce) baseSpeed *= 1.25;

      let desiredVx = 0;
      let desiredVy = 0;

      if (overrideMoveX != null && overrideMoveY != null) {
        const dx = overrideMoveX - u.x;
        const dy = overrideMoveY - u.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1) {
          desiredVx = (dx / dist) * baseSpeed;
          desiredVy = (dy / dist) * baseSpeed;
          u.facing = Math.atan2(dy, dx);
        }
      } else if (u.blindTimer > 0) {
        // Blinded Giant wanders erratically
        const angle = u.facing + Math.sin(this.time * 5 + u.id) * 2.2 * dt;
        u.facing = angle;
        desiredVx = Math.cos(angle) * baseSpeed * 0.7;
        desiredVy = Math.sin(angle) * baseSpeed * 0.7;
      } else if (u.kind === 'boar' && u.burnTimer > 0) {
        // Burning boar runs wildly
        const angle = u.facing + Math.sin(this.time * 9 + u.id) * 3.5 * dt;
        u.facing = angle;
        desiredVx = Math.cos(angle) * baseSpeed;
        desiredVy = Math.sin(angle) * baseSpeed;
      } else if (target) {
        const dx = target.x - u.x;
        const dy = target.y - u.y;
        const dist = Math.hypot(dx, dy);
        const effectiveRange = this.getEffectiveRange(u);
        u.facing = Math.atan2(dy, dx);

        if (dist > effectiveRange * 0.88) {
          desiredVx = (dx / dist) * baseSpeed;
          desiredVy = (dy / dist) * baseSpeed;
        } else if (spec.ranged && !u.isFrog && dist < effectiveRange * 0.42 && u.kind !== 'flamethrower' && u.kind !== 'dragon') {
          // Slight kiting for ranged units
          desiredVx = -(dx / dist) * baseSpeed * 0.45;
          desiredVy = -(dy / dist) * baseSpeed * 0.45;
        }
      } else if (u.kind === 'horse' && u.faction === 'neutral') {
        // Neutral horse wanders gently
        const wander = Math.sin(this.time * 1.3 + u.id) * 0.8;
        u.facing += wander * dt;
        desiredVx = Math.cos(u.facing) * 24;
        desiredVy = Math.sin(u.facing) * 24;
      }

      // Separation force from nearby units
      this.unitGrid.queryRadius(u.x, u.y, u.radius * 2.6 + 12, this.queryUnitsBuf);
      let sepX = 0;
      let sepY = 0;
      for (const other of this.queryUnitsBuf) {
        if (other.id === u.id || other.inTreeId != null || other.mountId != null) continue;
        if ((u.kind === 'dragon') !== (other.kind === 'dragon')) continue;
        const dx = u.x - other.x;
        const dy = u.y - other.y;
        const dist = Math.hypot(dx, dy);
        const minSep = u.radius + other.radius + 1;
        if (dist > 0.01 && dist < minSep) {
          const push = ((minSep - dist) / minSep) * 140;
          sepX += (dx / dist) * push;
          sepY += (dy / dist) * push;
        }
      }

      // Ice low-friction inertia vs normal crisp steering
      const accel = onIce ? 2.4 : 14.0;
      u.vx += (desiredVx + sepX - u.vx) * Math.min(1, accel * dt);
      u.vy += (desiredVy + sepY - u.vy) * Math.min(1, accel * dt);

      u.x += u.vx * dt;
      u.y += u.vy * dt;

      // Collide with Walls & solid Trees (non-flying only)
      if (!isFlying) {
        this.terrainGrid.queryRadius(u.x, u.y, u.radius + 26, this.queryTerrainBuf);
        for (const t of this.queryTerrainBuf) {
          if (t.kind === 'wall') {
            const dx = u.x - t.x;
            const dy = u.y - t.y;
            const dist = Math.hypot(dx, dy);
            const minD = u.radius + t.radius;
            if (dist < minD) {
              if (dist > 0.01) {
                u.x = t.x + (dx / dist) * minD;
                u.y = t.y + (dy / dist) * minD;
              }
              // Melee heavy units chip walls blocking them
              if (!spec.ranged && target && u.attackTimer <= 0) {
                t.hp -= spec.damage * 0.7;
                u.attackTimer = spec.attackCooldown;
                u.swingTimer = 0.16;
              }
            }
          }
        }
      }

      this.clampBounds(u);

      // Combat & special abilities
      this.tryAttackOrSpecial(u, unitById, dt);
    }

    // Handle unit deaths cleanly
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.hp <= 0) {
        this.handleUnitDeath(u);
        this.units.splice(i, 1);
      }
    }
  }

  private getEffectiveRange(u: Unit): number {
    if (u.carryingBarrel) return 260;
    if (u.isFrog) return 22 * u.frogScale;
    const spec = UNIT_SPECS[u.kind];
    if (u.inTreeId != null && u.kind === 'sniper') return spec.range * 1.2;
    return spec.range;
  }

  private findNearestEnemy(u: Unit, unitById: Map<number, Unit>, dt: number): Unit | null {
    u.retargetTimer -= dt;
    if (u.targetId != null && u.retargetTimer > 0) {
      const cached = unitById.get(u.targetId);
      if (cached && cached.hp > 0 && this.areEnemies(u, cached)) {
        return cached;
      }
    }
    u.retargetTimer = 0.22 + Math.random() * 0.18;

    let best: Unit | null = null;
    let bestScore = Infinity;

    // Fast spatial query first (280px), fallback to full scan
    const searchR = u.kind === 'sniper' ? 520 : 280;
    this.unitGrid.queryRadius(u.x, u.y, searchR, this.queryUnitsBuf);
    const list = this.queryUnitsBuf.length > 0 ? this.queryUnitsBuf : this.units;

    const checkList = (candidates: Unit[]) => {
      for (const other of candidates) {
        if (!this.areEnemies(u, other)) continue;
        // Snipers inside trees are harder to spot from afar
        const d = Math.hypot(other.x - u.x, other.y - u.y);
        let score = d;
        // Rats prioritize Ants!
        if (u.kind === 'rat' && other.baseKind === 'ant') score *= 0.65;
        if (score < bestScore) {
          bestScore = score;
          best = other;
        }
      }
    };

    checkList(list);
    if (!best && list !== this.units) {
      checkList(this.units);
    }

    u.targetId = best ? (best as Unit).id : null;
    return best;
  }

  private tryAttackOrSpecial(u: Unit, unitById: Map<number, Unit>, _dt: number): void {
    // Necromancer corpse reanimation
    if (u.kind === 'necromancer' && !u.isFrog && !u.isZombie && u.attackTimer <= 0) {
      for (let i = this.decals.length - 1; i >= 0; i--) {
        const d = this.decals[i];
        if (
          d.kind === 'corpse' &&
          d.corpseKind !== 'zombie' &&
          d.corpseKind !== 'dragon' &&
          d.corpseKind !== 'horse' &&
          Math.hypot(d.x - u.x, d.y - u.y) < 220
        ) {
          this.decals.splice(i, 1);
          const skel = this.createUnit('skeleton', d.x, d.y, u.teamColor);
          skel.faction = u.faction;
          this.units.push(skel);
          u.attackTimer = 1.0;
          u.swingTimer = 0.2;
          this.sound.play('magic');
          for (let p = 0; p < 8; p++) {
            this.spawnParticle(d.x, d.y, (Math.random() - 0.5) * 60, -20 - Math.random() * 40, 3.5, '#a855f7', 0.45);
          }
          return;
        }
      }
    }

    const target = u.targetId != null ? unitById.get(u.targetId) : null;
    if (!target || target.hp <= 0 || !this.areEnemies(u, target)) return;

    const dx = target.x - u.x;
    const dy = target.y - u.y;
    const dist = Math.hypot(dx, dy);
    const range = this.getEffectiveRange(u);

    if (u.attackTimer > 0) return;

    // Ape / Giant Barrel Artillery throw!
    if (u.carryingBarrel && dist <= 270) {
      u.carryingBarrel = false;
      u.attackTimer = 1.1;
      u.swingTimer = 0.2;
      this.spawnArcProjectile('thrown_barrel', u, target.x, target.y, 130, 68, 220);
      return;
    }

    if (dist > range + target.radius) return;

    u.facing = Math.atan2(dy, dx);
    const spec = UNIT_SPECS[u.kind];
    u.attackTimer = u.isFrog ? 0.72 : spec.attackCooldown;
    u.swingTimer = 0.18;

    // Frog attacks! Giant Frogs swallow small units whole!
    if (u.isFrog) {
      if (u.frogScale >= 1.8 && target.radius < u.radius * 0.75) {
        // Swallow whole!
        target.hp = 0;
        u.hp = Math.min(u.maxHp, u.hp + 20);
        this.sound.play('frog');
      } else {
        this.damageUnit(target, 12 * u.frogScale, u);
        this.sound.play('frog');
      }
      return;
    }

    switch (u.kind) {
      case 'soldier':
        this.spawnLinearProjectile('bullet', u, target.x, target.y, spec.damage, 420, 0);
        this.sound.play('gun');
        break;
      case 'sniper':
        this.spawnLinearProjectile('sniper_bullet', u, target.x, target.y, spec.damage, 780, 1);
        this.sound.play('sniper');
        break;
      case 'archer':
        this.spawnLinearProjectile('arrow', u, target.x, target.y, spec.damage, 340, 0);
        this.sound.play('bow');
        break;
      case 'ninja':
        if (dist > 34) {
          this.spawnLinearProjectile('shuriken', u, target.x, target.y, spec.damage * 0.78, 360, 0);
          this.sound.play('shuriken');
        } else {
          this.damageUnit(target, spec.damage * 1.15, u);
          this.sound.play('slash');
        }
        break;
      case 'grenadier':
        this.spawnArcProjectile('grenade', u, target.x, target.y, spec.damage, 48, 210);
        this.sound.play('bow');
        break;
      case 'flamethrower':
        this.spawnFlameCone(u, target.x, target.y, spec.damage, 120);
        this.sound.play('flame');
        break;
      case 'dragon':
        this.spawnFlameCone(u, target.x, target.y, spec.damage, 170);
        this.sound.play('roar');
        break;
      case 'mage':
        if (!target.isFrog && Math.random() < 0.42) {
          this.spawnLinearProjectile('polymorph_orb', u, target.x, target.y, 4, 240, 0);
        } else {
          this.spawnLinearProjectile('magic_bolt', u, target.x, target.y, spec.damage, 290, 0);
        }
        this.sound.play('magic');
        break;
      case 'necromancer':
        this.spawnLinearProjectile('magic_bolt', u, target.x, target.y, spec.damage, 270, 0);
        this.sound.play('magic');
        break;
      case 'giant':
        // AoE club smash!
        this.unitGrid.queryRadius(target.x, target.y, 48, this.queryUnitsBuf);
        for (const victim of this.queryUnitsBuf) {
          if (this.areEnemies(u, victim)) {
            this.damageUnit(victim, spec.damage, u);
            const ka = Math.atan2(victim.y - u.y, victim.x - u.x);
            victim.vx += Math.cos(ka) * 180;
            victim.vy += Math.sin(ka) * 180;
          }
        }
        this.sound.play('slash');
        break;
      case 'snake':
        this.damageUnit(target, spec.damage, u);
        target.poisonTimer = Math.max(target.poisonTimer, 4.0);
        this.sound.play('bite');
        break;
      case 'zombie':
        this.damageUnit(target, spec.damage, u);
        this.sound.play('bite');
        if (target.hp <= 0 || (!target.isZombie && target.hp < target.maxHp * 0.25 && Math.random() < 0.35)) {
          this.infectZombie(target, u);
        }
        break;
      default: {
        // Melee attacks (Roman, Cavalry, Boar, Rat, Ant, Soldier Ant, Ape, Alligator, Piranha, Cheetah, Horse, Skeleton)
        let dmg = spec.damage;
        if (u.kind === 'rat' && target.baseKind === 'ant') dmg *= 1.9;
        if (u.kind === 'cavalry' || u.kind === 'boar' || u.kind === 'ape') {
          const ka = Math.atan2(target.y - u.y, target.x - u.x);
          target.vx += Math.cos(ka) * 110;
          target.vy += Math.sin(ka) * 110;
        }
        this.damageUnit(target, dmg, u);
        this.sound.play(u.kind === 'roman' || u.kind === 'cavalry' || u.kind === 'skeleton' ? 'slash' : 'bite');
        break;
      }
    }
  }

  private infectZombie(victim: Unit, attacker: Unit): void {
    if (victim.isZombie || victim.kind === 'dragon' || victim.kind === 'skeleton') return;
    victim.isZombie = true;
    victim.faction = attacker.faction;
    victim.teamColor = attacker.teamColor;
    victim.hp = Math.max(30, victim.maxHp * 0.65);
    victim.targetId = null;
    for (let i = 0; i < 6; i++) {
      this.spawnParticle(victim.x, victim.y, (Math.random() - 0.5) * 60, -25, 3, '#4ade80', 0.45);
    }
  }

  private polymorphToFrog(victim: Unit): void {
    if (victim.isFrog) return;
    const scale = Math.max(0.7, Math.min(2.6, victim.radius / 9.2));
    victim.isFrog = true;
    victim.frogScale = scale;
    victim.kind = 'frog';
    victim.radius = 8.5 * scale;
    victim.hp = Math.min(victim.hp, 45 * scale * scale);
    victim.maxHp = Math.max(victim.hp, 45 * scale * scale);
    victim.carryingBarrel = false;
    victim.inTreeId = null;
    this.sound.play('frog');
    for (let i = 0; i < 10; i++) {
      this.spawnParticle(
        victim.x,
        victim.y,
        (Math.random() - 0.5) * 90,
        (Math.random() - 0.5) * 90,
        4,
        '#f472b6',
        0.5
      );
    }
  }

  private spawnLinearProjectile(
    kind: Projectile['kind'],
    owner: Unit,
    tx: number,
    ty: number,
    damage: number,
    speed: number,
    pierce: number
  ): void {
    const dx = tx - owner.x;
    const dy = ty - owner.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    const spread = kind === 'bullet' ? (Math.random() - 0.5) * 0.12 : (Math.random() - 0.5) * 0.04;
    const ang = Math.atan2(dy, dx) + spread;

    this.projectiles.push({
      id: this.nextId++,
      kind,
      faction: owner.faction,
      ownerId: owner.id,
      x: owner.x + Math.cos(ang) * (owner.radius + 4),
      y: owner.y + Math.sin(ang) * (owner.radius + 4),
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      startX: owner.x,
      startY: owner.y,
      targetX: tx,
      targetY: ty,
      z: 0,
      vz: 0,
      damage,
      radius: kind === 'sniper_bullet' ? 4 : 3.5,
      aoeRadius: 0,
      life: Math.min(1.6, (d + 120) / speed),
      maxLife: 1.6,
      pierce,
      hitIds: new Set([owner.id]),
    });
  }

  private spawnArcProjectile(
    kind: 'grenade' | 'thrown_barrel',
    owner: Unit,
    tx: number,
    ty: number,
    damage: number,
    aoeRadius: number,
    speed: number
  ): void {
    const dx = tx - owner.x;
    const dy = ty - owner.y;
    const dist = Math.max(20, Math.hypot(dx, dy));
    const flightTime = dist / speed;
    this.projectiles.push({
      id: this.nextId++,
      kind,
      faction: owner.faction,
      ownerId: owner.id,
      x: owner.x,
      y: owner.y,
      vx: dx / flightTime,
      vy: dy / flightTime,
      startX: owner.x,
      startY: owner.y,
      targetX: tx,
      targetY: ty,
      z: 4,
      vz: 140 * flightTime,
      damage,
      radius: kind === 'thrown_barrel' ? 10 : 5,
      aoeRadius,
      life: flightTime,
      maxLife: flightTime,
      pierce: 0,
      hitIds: new Set([owner.id]),
    });
  }

  private spawnFlameCone(owner: Unit, tx: number, ty: number, damage: number, speed: number): void {
    const baseAng = Math.atan2(ty - owner.y, tx - owner.x);
    for (let i = 0; i < 2; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 0.42;
      this.projectiles.push({
        id: this.nextId++,
        kind: 'flame',
        faction: owner.faction,
        ownerId: owner.id,
        x: owner.x + Math.cos(ang) * (owner.radius + 4),
        y: owner.y + Math.sin(ang) * (owner.radius + 4),
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        startX: owner.x,
        startY: owner.y,
        targetX: tx,
        targetY: ty,
        z: 0,
        vz: 0,
        damage,
        radius: 9,
        aoeRadius: 0,
        life: 0.55,
        maxLife: 0.55,
        pierce: 4,
        hitIds: new Set([owner.id]),
      });
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.kind === 'grenade' || p.kind === 'thrown_barrel') {
        p.z = Math.max(0, p.z + p.vz * dt);
        p.vz -= 280 * dt;
        if (p.life <= 0) {
          this.explode(p.x, p.y, p.aoeRadius, p.damage, p.faction, p.kind === 'thrown_barrel');
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.life <= 0 || p.x < 0 || p.y < 0 || p.x > this.width || p.y > this.height) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Flame ignites oil puddles and trees & melts ice
      if (p.kind === 'flame') {
        for (const d of this.decals) {
          if (d.kind === 'oil' && Math.hypot(d.x - p.x, d.y - p.y) < d.radius + 10) {
            d.kind = 'fire';
            d.life = 5.5;
            d.maxLife = 5.5;
          }
        }
        this.terrainGrid.queryRadius(p.x, p.y, 24, this.queryTerrainBuf);
        for (const t of this.queryTerrainBuf) {
          if (t.kind === 'tree' && Math.hypot(t.x - p.x, t.y - p.y) < t.radius + 8) {
            t.burnTimer = 4.5;
          } else if (t.kind === 'barrel' && Math.hypot(t.x - p.x, t.y - p.y) < t.radius + 8) {
            t.hp = 0;
          } else if (t.kind === 'ice' && Math.hypot(t.x - p.x, t.y - p.y) < t.radius) {
            t.kind = 'water';
          }
        }
      }

      // Check collision with Walls & Barrels
      let hitTerrain = false;
      this.terrainGrid.queryRadius(p.x, p.y, 22, this.queryTerrainBuf);
      for (const t of this.queryTerrainBuf) {
        if ((t.kind === 'wall' || t.kind === 'barrel') && Math.hypot(t.x - p.x, t.y - p.y) < t.radius + p.radius) {
          t.hp -= p.damage;
          hitTerrain = true;
          this.spawnParticle(p.x, p.y, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50, 2.5, '#cbd5e1', 0.25);
          break;
        }
      }
      if (hitTerrain && p.kind !== 'flame') {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Check collision with enemy units
      this.unitGrid.queryRadius(p.x, p.y, p.radius + 28, this.queryUnitsBuf);
      let consumed = false;
      for (const u of this.queryUnitsBuf) {
        if (u.hp <= 0 || p.hitIds.has(u.id)) continue;
        if (u.faction === p.faction) continue;
        if (u.inTreeId != null && Math.random() < 0.72) continue; // Tree cover protects Sniper!

        if (Math.hypot(u.x - p.x, u.y - p.y) < u.radius + p.radius) {
          p.hitIds.add(u.id);

          // Ninja agile projectile dodge!
          if (u.kind === 'ninja' && !u.isFrog && p.kind !== 'flame' && Math.random() < 0.32) {
            this.spawnParticle(u.x, u.y, 0, -10, 7, '#cbd5e1', 0.28);
            continue;
          }

          if (p.kind === 'polymorph_orb') {
            this.polymorphToFrog(u);
          } else {
            let dmg = p.damage;
            // Roman frontal shield blocks 65% of projectiles from front
            if (u.kind === 'roman' && !u.isFrog && p.kind !== 'flame') {
              const incomingAngle = Math.atan2(p.vy, p.vx);
              const diff = Math.abs(Math.atan2(Math.sin(incomingAngle - u.facing + Math.PI), Math.cos(incomingAngle - u.facing + Math.PI)));
              if (diff < 1.1) dmg *= 0.35;
            }
            // Archer blinds Giant!
            if (p.kind === 'arrow' && u.kind === 'giant' && !u.isFrog && Math.random() < 0.28) {
              u.blindTimer = 3.5;
            }
            if (p.kind === 'flame') {
              u.burnTimer = Math.max(u.burnTimer, 2.2);
            }
            this.damageUnit(u, dmg, null);
          }

          if (p.pierce > 0) {
            p.pierce--;
          } else {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damageUnit(victim: Unit, amount: number, attacker: Unit | null): void {
    victim.hp -= amount;
    victim.hitFlash = 0.14;
    if (attacker && victim.targetId == null) {
      victim.targetId = attacker.id;
    }
    if (Math.random() < 0.5) {
      this.spawnParticle(
        victim.x,
        victim.y,
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 60,
        2.6,
        victim.isZombie ? '#4ade80' : '#ef4444',
        0.28
      );
    }
  }

  private handleUnitDeath(u: Unit): void {
    if (u.inTreeId != null) {
      const tree = this.terrain.find((t) => t.id === u.inTreeId);
      if (tree) tree.occupantId = null;
    }

    // Riderless Horse survives when Cavalry dies!
    if (u.kind === 'cavalry' && !u.isFrog && !u.isZombie && this.units.length < MAX_UNITS) {
      const horse = this.createUnit('horse', u.x, u.y, null);
      horse.faction = 'neutral';
      horse.teamColor = null;
      this.units.push(horse);
    }

    // Slime splits into 2 smaller Slimes!
    if (u.kind === 'slime' && !u.isFrog && u.slimeGen < 2 && this.units.length < MAX_UNITS - 2) {
      for (let s = 0; s < 2; s++) {
        const ang = Math.random() * Math.PI * 2;
        const child = this.createUnit('slime', u.x + Math.cos(ang) * 8, u.y + Math.sin(ang) * 8, u.teamColor);
        child.faction = u.faction;
        child.slimeGen = u.slimeGen + 1;
        child.radius = u.radius * 0.72;
        child.hp = u.maxHp * 0.45;
        child.maxHp = child.hp;
        this.units.push(child);
      }
    }

    // Leave corpse for Ants & Necromancers
    if (this.decals.length < MAX_DECALS && u.kind !== 'slime' && u.kind !== 'skeleton') {
      this.decals.push({
        id: this.nextId++,
        kind: 'corpse',
        x: u.x,
        y: u.y,
        radius: u.radius,
        life: 16,
        maxLife: 16,
        corpseKind: u.kind,
        corpseColor: UNIT_SPECS[u.kind]?.color ?? '#9ca3af',
        claimedByAntId: null,
      });
    }
  }

  private explode(
    x: number,
    y: number,
    radius: number,
    damage: number,
    faction: string,
    spawnFire: boolean
  ): void {
    this.sound.play('explosion');

    // Ring & fire particles
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: radius,
      color: '#f97316',
      alpha: 0.7,
      life: 0.28,
      maxLife: 0.28,
      ring: true,
    });
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 140;
      this.spawnParticle(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        4 + Math.random() * 4,
        i % 2 === 0 ? '#f97316' : '#fde047',
        0.42
      );
    }

    if (this.decals.length < MAX_DECALS) {
      this.decals.push({
        id: this.nextId++,
        kind: spawnFire ? 'fire' : 'scorch',
        x,
        y,
        radius: radius * 0.52,
        life: spawnFire ? 4.5 : 10,
        maxLife: spawnFire ? 4.5 : 10,
      });
    }

    // Damage units in blast radius
    this.unitGrid.queryRadius(x, y, radius + 24, this.queryUnitsBuf);
    for (const u of this.queryUnitsBuf) {
      const dist = Math.hypot(u.x - x, u.y - y);
      if (dist <= radius + u.radius) {
        const falloff = 1 - (dist / (radius + u.radius)) * 0.55;
        // Neutral hazards hurt everyone; grenades hurt enemies + slight friendly fire
        const mult = faction === 'neutral' || u.faction !== faction ? 1 : 0.35;
        this.damageUnit(u, damage * falloff * mult, null);
        if (spawnFire) u.burnTimer = Math.max(u.burnTimer, 2.5);
        const ang = Math.atan2(u.y - y, u.x - x);
        u.vx += Math.cos(ang) * 210 * falloff;
        u.vy += Math.sin(ang) * 210 * falloff;
      }
    }

    // Damage / chain-trigger terrain
    this.terrainGrid.queryRadius(x, y, radius + 24, this.queryTerrainBuf);
    for (const t of this.queryTerrainBuf) {
      if (Math.hypot(t.x - x, t.y - y) <= radius + t.radius) {
        if (t.kind === 'wall' || t.kind === 'barrel' || t.kind === 'mine') {
          t.hp -= damage * 1.1;
        } else if (t.kind === 'tree') {
          t.burnTimer = 4.0;
        } else if (t.kind === 'ice') {
          t.kind = 'water';
        }
      }
    }
  }

  private spillOil(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      if (this.decals.length >= MAX_DECALS) break;
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 18;
      this.decals.push({
        id: this.nextId++,
        kind: 'oil',
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        radius: 16 + Math.random() * 10,
        life: 30,
        maxLife: 30,
      });
    }
  }

  private spawnLeafPuff(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      this.spawnParticle(x, y, (Math.random() - 0.5) * 60, -10 - Math.random() * 40, 3.2, '#22c55e', 0.45);
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    life: number
  ): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push({ x, y, vx, vy, size, color, alpha: 1, life, maxLife: life });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private clampBounds(u: Unit): void {
    const pad = u.radius + 4;
    if (u.x < pad) {
      u.x = pad;
      u.vx = Math.abs(u.vx) * 0.4;
    } else if (u.x > this.width - pad) {
      u.x = this.width - pad;
      u.vx = -Math.abs(u.vx) * 0.4;
    }
    if (u.y < pad) {
      u.y = pad;
      u.vy = Math.abs(u.vy) * 0.4;
    } else if (u.y > this.height - pad) {
      u.y = this.height - pad;
      u.vy = -Math.abs(u.vy) * 0.4;
    }
  }

  getHudStats(): HudStats {
    const counts = new Map<string, number>();
    let redTotal = 0;
    let blueTotal = 0;

    for (const u of this.units) {
      const label = u.isFrog ? 'Frog' : UNIT_SPECS[u.kind].name;
      counts.set(label, (counts.get(label) ?? 0) + 1);
      if (u.teamColor === 'red') redTotal++;
      else if (u.teamColor === 'blue') blueTotal++;
    }

    return { counts, redTotal, blueTotal };
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Clean white sketchbook background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.width, this.height);

    // Team Battle split overlay
    if (this.teamBattleMode) {
      const mid = this.width * 0.5;
      if (!this.battleStarted) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.04)';
        ctx.fillRect(0, 0, mid, this.height);
        ctx.fillStyle = 'rgba(59, 130, 246, 0.04)';
        ctx.fillRect(mid, 0, mid, this.height);

        ctx.save();
        ctx.strokeStyle = 'rgba(17, 24, 39, 0.2)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(mid, 0);
        ctx.lineTo(mid, this.height);
        ctx.stroke();
        ctx.restore();

        ctx.font = '800 13px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillStyle = 'rgba(220, 38, 38, 0.65)';
        ctx.fillText('RED TEAM', 22, 32);
        ctx.fillStyle = 'rgba(37, 99, 235, 0.65)';
        ctx.fillText('BLUE TEAM', mid + 22, 32);
      }
    }

    // 1. Ground decals & surfaces (water, ice)
    for (const t of this.terrain) {
      if (t.kind === 'water' || t.kind === 'ice') {
        drawTerrainItem(ctx, t, this.time);
      }
    }
    for (const d of this.decals) {
      drawDecal(ctx, d, this.time);
    }

    // 2. Ground traps & solid terrain (mine, banana, wall, barrel, tree)
    for (const t of this.terrain) {
      if (t.kind !== 'water' && t.kind !== 'ice') {
        drawTerrainItem(ctx, t, this.time);
      }
    }

    // 3. Ground units sorted by Y for natural overlap, then flying Dragons on top
    const groundUnits: Unit[] = [];
    const flyingUnits: Unit[] = [];
    for (const u of this.units) {
      if (u.kind === 'dragon') flyingUnits.push(u);
      else groundUnits.push(u);
    }
    groundUnits.sort((a, b) => a.y - b.y);

    for (const u of groundUnits) {
      drawUnit(ctx, u, this.time);
    }
    for (const u of flyingUnits) {
      drawUnit(ctx, u, this.time);
    }

    // 4. Projectiles
    for (const p of this.projectiles) {
      drawProjectile(ctx, p);
    }

    // 5. Particles
    for (const pt of this.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife) * pt.alpha;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (pt.ring) {
        const progress = 1 - pt.life / pt.maxLife;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 4 * (1 - progress);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.3 + progress * 0.75), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
