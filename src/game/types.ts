export type CategoryTab = 'army' | 'animals' | 'mythical' | 'terrain';

export type PaintableUnitKind =
  // Army (8)
  | 'soldier'
  | 'flamethrower'
  | 'sniper'
  | 'roman'
  | 'grenadier'
  | 'archer'
  | 'cavalry'
  | 'ninja'
  // Animals (8)
  | 'boar'
  | 'rat'
  | 'ant'
  | 'ape'
  | 'alligator'
  | 'piranha'
  | 'snake'
  | 'cheetah'
  // Mythical (6)
  | 'zombie'
  | 'slime'
  | 'mage'
  | 'giant'
  | 'dragon'
  | 'necromancer';

export type SpawnedUnitKind =
  | PaintableUnitKind
  | 'soldier_ant'
  | 'horse'
  | 'skeleton'
  | 'frog';

export type TerrainKind =
  | 'wall'
  | 'water'
  | 'ice'
  | 'mine'
  | 'banana'
  | 'barrel'
  | 'tree';

export type ToolId = PaintableUnitKind | TerrainKind;

export type BrushFactionMode = 'auto' | 'red' | 'blue';

export interface UnitSpec {
  id: SpawnedUnitKind;
  name: string;
  category: CategoryTab | 'special';
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  range: number;
  attackCooldown: number;
  color: string;
  flying?: boolean;
  ranged?: boolean;
  aquaticBoost?: boolean;
  waterDependent?: boolean;
  shieldFront?: boolean;
  weight: number;
}

export interface Unit {
  id: number;
  kind: SpawnedUnitKind;
  /** Original kind before frog/zombie transformation */
  baseKind: SpawnedUnitKind;
  /** Faction string: 'red', 'blue', 'neutral', or 'species:<kind>' */
  faction: string;
  /** Team color badge if any */
  teamColor: 'red' | 'blue' | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  facing: number; // radians
  attackTimer: number;
  animTime: number;
  hitFlash: number;
  /** Status effects */
  burnTimer: number;
  poisonTimer: number;
  slipTimer: number;
  blindTimer: number;
  /** Special states */
  isZombie: boolean;
  isFrog: boolean;
  frogScale: number;
  slimeGen: number; // 0 = full, 1 = medium, 2 = mini
  inTreeId: number | null; // Sniper hiding in a tree
  carryingBarrel: boolean;
  carryingCorpse: boolean;
  mountId: number | null; // Ape riding a horse or giant frog
  riderId: number | null; // Horse or giant frog being ridden by an ape
  /** Attack lunge/recoil animation timer */
  swingTimer: number;
  /** Target lock cache */
  targetId: number | null;
  retargetTimer: number;
}

export interface TerrainItem {
  id: number;
  kind: TerrainKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  /** Mine arm timer, or banana slip count, or barrel tipped state */
  timer: number;
  tipped?: boolean;
  occupantId?: number | null; // Sniper inside tree
  burnTimer?: number;
}

export type ProjectileKind =
  | 'bullet'
  | 'sniper_bullet'
  | 'arrow'
  | 'shuriken'
  | 'grenade'
  | 'magic_bolt'
  | 'polymorph_orb'
  | 'thrown_barrel'
  | 'flame';

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  faction: string;
  ownerId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  z: number; // height for arcing projectiles
  vz: number;
  damage: number;
  radius: number;
  aoeRadius: number;
  life: number;
  maxLife: number;
  pierce: number;
  hitIds: Set<number>;
}

export type DecalKind = 'oil' | 'fire' | 'scorch' | 'corpse' | 'anthill';

export interface Decal {
  id: number;
  kind: DecalKind;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  /** For corpses */
  corpseKind?: SpawnedUnitKind;
  corpseColor?: string;
  claimedByAntId?: number | null;
  /** For anthills */
  faction?: string;
  teamColor?: 'red' | 'blue' | null;
  food?: number;
  spawnTimer?: number;
  antCount?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity?: number;
  ring?: boolean;
}

export interface PaletteEntry {
  id: ToolId;
  name: string;
  category: CategoryTab;
  isTerrain: boolean;
}
