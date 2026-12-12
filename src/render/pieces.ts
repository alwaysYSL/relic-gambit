import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BISHOP, BLACK, type Color, KING, KNIGHT, PAWN, type PieceType, QUEEN, ROOK, WHITE } from '../engine/types';
import { pieceIcon } from './pieceIcon';

/** Pieces are modelled taller than real proportions so they read well from a steep camera. */
const HEIGHT_SCALE = 1.3;
const LATHE_SEGMENTS = 8;
/** Size of the flat top-view token, in board squares per icon pixel. */
const TOKEN_PIXEL = 0.05;
const TOKEN_UNIT = 16;

type Profile = Array<[radius: number, height: number]>;

const FOOT: Profile = [[0, 0], [0.34, 0], [0.34, 0.09], [0.24, 0.15]];

/**
 * Half silhouettes spun around the vertical axis. Each type has its own height and a
 * distinct top (ball, tower, mitre, crown, cross) so it can be told apart at low resolution.
 */
const PROFILES: Record<number, Profile> = {
  [PAWN]: [...FOOT, [0.11, 0.42], [0.19, 0.47], [0.19, 0.52], [0.1, 0.55], [0, 0.55]],
  [ROOK]: [...FOOT, [0.22, 0.55], [0.34, 0.62], [0.34, 0.95], [0.22, 0.95], [0.22, 0.8], [0, 0.8]],
  [BISHOP]: [...FOOT, [0.1, 0.55], [0.2, 0.62], [0.2, 0.68], [0.12, 0.72], [0.21, 0.9], [0, 1.2]],
  [QUEEN]: [...FOOT, [0.12, 0.7], [0.22, 0.76], [0.22, 0.82], [0.14, 0.86], [0.34, 1.25], [0.22, 1.15], [0, 1.12]],
  [KING]: [...FOOT, [0.14, 0.75], [0.25, 0.81], [0.25, 0.87], [0.16, 0.91], [0.3, 1.2], [0.22, 1.27], [0, 1.27]],
  [KNIGHT]: [...FOOT, [0.22, 0.2], [0, 0.2]],
};

/** Knight head in profile, extruded sideways. */
const KNIGHT_HEAD: Array<[number, number]> = [
  [0.22, 0.18], [0.27, 0.5], [0.34, 0.78], [0.24, 1.02], [0.1, 1.16], [0.06, 1.06], [-0.02, 1.08],
  [-0.3, 0.82], [-0.37, 0.66], [-0.3, 0.59], [-0.1, 0.68], [-0.21, 0.38], [-0.22, 0.18],
];

function lathe(profile: Profile): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), LATHE_SEGMENTS);
}

function ball(radius: number, height: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(radius, 8, 5).translate(0, height, 0);
}

function buildGeometry(type: PieceType): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [lathe(PROFILES[type])];
  if (type === PAWN) parts.push(ball(0.17, 0.7));
  if (type === BISHOP) parts.push(ball(0.08, 1.22));
  if (type === QUEEN) parts.push(ball(0.1, 1.24));
  if (type === KING) {
    parts.push(new THREE.BoxGeometry(0.12, 0.42, 0.12).translate(0, 1.47, 0));
    parts.push(new THREE.BoxGeometry(0.4, 0.12, 0.12).translate(0, 1.5, 0));
  }
  if (type === KNIGHT) {
    const shape = new THREE.Shape(KNIGHT_HEAD.map(([x, y]) => new THREE.Vector2(x, y)));
    parts.push(new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: false }).translate(0, 0, -0.14));
  }
  // Non-indexed geometry gives every face its own normal: the faceted low-poly look.
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  parts.forEach((g) => g.dispose());
  merged.scale(1, HEIGHT_SCALE, 1);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Cel shading ramp. Texel i covers surface-to-light angles from facing away (left)
 * to facing the light (right): one shadow tone, then three lit tones.
 */
function toonSteps(): THREE.DataTexture {
  const steps = new THREE.DataTexture(new Uint8Array([70, 70, 70, 70, 125, 170, 215, 255]), 8, 1, THREE.RedFormat);
  steps.minFilter = steps.magFilter = THREE.NearestFilter;
  steps.needsUpdate = true;
  return steps;
}

const TONES: Record<Color, { body: number; outline: number }> = {
  [WHITE]: { body: 0xddd3bc, outline: 0x0c0a0e },
  [BLACK]: { body: 0x50476a, outline: 0xa99cc4 },
};

/**
 * Builds piece objects. Each holds a 3D model for the tilted view and a flat token
 * for the top view, where 3D pieces seen from above would all look like discs.
 * Geometry, textures and materials are shared between all pieces of a kind.
 */
export class PieceFactory {
  private readonly geometries = new Map<PieceType, THREE.BufferGeometry>();
  private readonly tokens = new Map<number, { geometry: THREE.BufferGeometry; material: THREE.MeshBasicMaterial }>();
  private readonly gradient = toonSteps();
  private readonly body: Record<Color, THREE.Material>;
  private readonly outline: Record<Color, THREE.Material>;
  private readonly shadowGeometry = new THREE.CircleGeometry(0.42, 10).rotateX(-Math.PI / 2);
  private readonly shadowMaterial = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  constructor() {
    const body = (color: Color) => new THREE.MeshToonMaterial({ color: TONES[color].body, gradientMap: this.gradient });
    const outline = (color: Color) => new THREE.MeshBasicMaterial({ color: TONES[color].outline, side: THREE.BackSide });
    this.body = { [WHITE]: body(WHITE), [BLACK]: body(BLACK) };
    this.outline = { [WHITE]: outline(WHITE), [BLACK]: outline(BLACK) };
  }

  /**
   * Returns a group whose origin sits on the board at the centre of a square.
   * Children are named 'model', 'shadow' and 'token' so the view can switch between them.
   */
  create(piece: number): THREE.Group {
    const type = (piece & 7) as PieceType;
    const color = (piece >> 3) as Color;
    let geometry = this.geometries.get(type);
    if (!geometry) {
      geometry = buildGeometry(type);
      this.geometries.set(type, geometry);
    }
    const model = new THREE.Group();
    model.name = 'model';
    const body = new THREE.Mesh(geometry, this.body[color]);
    // Inverted hull: a slightly larger back-facing copy draws the outline.
    const hull = new THREE.Mesh(geometry, this.outline[color]);
    hull.scale.set(1.07, 1.02, 1.07);
    model.add(hull, body);
    // Knights face each other across the board.
    if (type === KNIGHT && color === BLACK) model.scale.x = -1;

    const shadow = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
    shadow.name = 'shadow';
    shadow.position.y = 0.012;

    const { geometry: tokenGeometry, material } = this.token(piece);
    const token = new THREE.Mesh(tokenGeometry, material);
    token.name = 'token';
    token.position.y = 0.02;

    const group = new THREE.Group();
    group.add(shadow, model, token);
    return group;
  }

  private token(piece: number): { geometry: THREE.BufferGeometry; material: THREE.MeshBasicMaterial } {
    let entry = this.tokens.get(piece);
    if (!entry) {
      const icon = pieceIcon((piece & 7) as PieceType, (piece >> 3) as Color, TOKEN_UNIT, 1);
      const texture = new THREE.CanvasTexture(icon);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.magFilter = texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      entry = {
        // Lies flat on the board with the top of the icon pointing away from the viewer.
        geometry: new THREE.PlaneGeometry(icon.width * TOKEN_PIXEL, icon.height * TOKEN_PIXEL).rotateX(-Math.PI / 2),
        material: new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.5 }),
      };
      this.tokens.set(piece, entry);
    }
    return entry;
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.tokens.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    });
    this.gradient.dispose();
    this.shadowGeometry.dispose();
    this.shadowMaterial.dispose();
    [WHITE, BLACK].forEach((c) => {
      this.body[c as Color].dispose();
      this.outline[c as Color].dispose();
    });
  }
}
