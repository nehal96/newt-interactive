/* A campaign as data: its sides, maps, forces and the staging of every step. */

/** A point in a map's km grid: east, north. */
export type Km = readonly [number, number];
/** A point in diorama metres (x, z), or in screen pixels. */
export type Pt = [number, number];

export type LightName = "day" | "night" | "morning" | "storm" | "clearing" | "dusk";
export type FormationState = "idle" | "fire" | "charge" | "rout";

export interface Side {
  name: string;
  color: string;
}

/** How a sprite moves and fights. Keyed by sprite id in `Campaign.roles`. */
export interface Role {
  /** Metres between figures in a block. */
  spacing: number;
  /** Metres per second. */
  speed: number;
  fps: number;
  gait: "walk" | "gallop";
  /** Guns keep their facing while they are hauled. */
  turns: boolean;
  afloat?: boolean;
  muzzle?: { reach: number; height: number; frame: number; reload: number; big: boolean };
}

/** `@id` anchors to an actor, a bare id to a formation, a point to the ground. */
export type Anchor = string | Km;
export type LabelKind = "place" | "river" | (string & {});
export type Label = readonly [text: string, at: Anchor, kind: LabelKind];

export interface Arrow {
  side: string;
  path: readonly Km[];
}

export interface FormationKey {
  /** A block's centre, or the shift applied to a layout. */
  at?: Km;
  layout?: string;
  state?: FormationState;
  /** 0 holds the block; 1 scatters it. */
  disorder?: number;
}

/** A body of figures that holds a block or a layout and moves between steps. */
export interface Formation {
  id: string;
  side: string;
  sprite: string;
  count: number;
  cols?: number;
  face: Km;
  /** By step id. A step with no key keeps the last one. */
  keys: Record<string, FormationKey>;
  layouts?: Record<string, readonly Km[]>;
  /** Figure indices that fall at a step, by step id. */
  falls?: Record<string, readonly number[]>;
  /** Where its round shot lands. */
  shellsAt?: { at: Km; spread: Km };
}

/** A figure that stands at a point or travels a path during one step. */
export interface Actor {
  id?: string;
  sprite: string;
  side: string;
  at?: Km;
  path?: readonly Km[];
  speed?: number;
  /** Metres behind the head of the path. */
  gap?: number;
  /** Metres to the side of the path. */
  lat?: number;
  /** Seconds before it sets off. */
  delay?: number;
  /** Radius in metres of the fog it lifts. */
  vision?: number;
  face?: Km;
  trail?: boolean;
  torch?: boolean;
}

export interface Stage {
  id: string;
  map: string;
  light: LightName;
  rain?: number;
  /** East, north, zoom. Without it the camera frames the step's labels, arrows and `frame`. */
  camera?: readonly [number, number, number];
  /** Further points the framed camera must show. */
  frame?: readonly Km[];
  /** An actor id the camera keeps in view until the reader moves it. */
  follow?: string;
  labels?: readonly Label[];
  arrows?: readonly Arrow[];
  actors?: readonly Actor[];
  /** Multiplies every formation's rate of fire. */
  volley?: number;
  /** A cooking fire, lit with smoke. */
  fire?: Km;
  /** Fog lifted from the start of the step: centre and radius in metres. */
  reveal?: readonly (readonly [Km, number])[];
  /** A route added to the journey's trail once the step is past. */
  trailAfter?: readonly Km[];
}

export interface CampaignMap {
  id: string;
  /** Names the chapter in the step counter. */
  chapter: string;
  /** Metres of diorama per km of country. */
  scale: number;
  origin: Km;
  /** Half the width of the ground, in metres. */
  extent: number;
  /** Folder of the baked ground: `ground.webp` and `ground.json`. */
  baked: string;
  height: (x: number, z: number) => number;
  legend: readonly { side: string; name: string }[];
  note: string;
  formations?: readonly Formation[];
  /** Glow after dark. */
  campfires?: readonly Km[];
  /** Figures fade out towards the ground's edge. */
  edgeFade?: boolean;
  /** Scenery sprites that turn translucent when a figure stands behind them. */
  seeThrough?: readonly string[];
  fog?: { seen: readonly (readonly [Km, number])[]; lit: readonly (readonly [Km, number])[] };
  /** Another map drawn inside this one: its km plus `offset` is this map's km. */
  inset?: { map: string; offset: Km };
  /** A journey keeps earlier steps' trails, with a flag where each ended. */
  journey?: boolean;
  glints: { count: number; size: number };
  /** Arrow shaft width in metres. */
  arrowWidth: number;
}

export interface Campaign {
  id: string;
  title: string;
  /** Folder holding `sprites.json`, `2x/` and `1x/`. */
  sprites: string;
  sides: Record<string, Side>;
  roles: Record<string, Role>;
  maps: readonly CampaignMap[];
  stages: readonly Stage[];
}

/** What `ground.json` holds: everything the bake decided that the runtime needs. */
export interface BakedGround {
  extent: number;
  /** Ground pixels per metre. */
  ppm: number;
  /** Sample points of shallow water, in metres, for glints. */
  water: Pt[];
  types: string[];
  /** Type index, x, z, heading: flattened. */
  scenery: number[];
}

/** One sprite's entry in `sprites.json`. Pixel values are at 2x. */
export interface SheetMeta {
  cell: [number, number];
  anchor: [number, number];
  dirs: number;
  anims: Record<string, number>;
  pages: number;
  /** Per frame: page, x, y, w, h, trim x, trim y. */
  frames: number[];
}
