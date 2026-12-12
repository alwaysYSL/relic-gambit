import * as THREE from 'three';
import {
  type Color,
  FLAG_CASTLE_KING,
  FLAG_CASTLE_QUEEN,
  FLAG_EN_PASSANT,
  type Move,
  WHITE,
  moveFlag,
  moveFrom,
  moveTo,
} from '../engine/types';
import { PieceFactory } from './pieces';
import { createBoardTexture } from './textures';

export interface BoardHandlers {
  /** Whether the piece on this square may be picked up right now. */
  canDrag(sq: number): boolean;
  onTap(sq: number): void;
  onDragStart(sq: number): void;
  /** `to` is null when the piece was released outside the board. */
  onDrop(from: number, to: number | null): void;
}

export interface Highlights {
  selected: number | null;
  targets: Array<{ sq: number; capture: boolean }>;
  lastMove: { from: number; to: number; byPlayer: boolean } | null;
  /** Square of a king in check, or null. */
  check: number | null;
}

interface Tween {
  object: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  duration: number;
  hop: number;
  done?: () => void;
}

/** The 3D scene is drawn at roughly this many pixels across, then upscaled without smoothing. */
const INTERNAL_WIDTH = 200;
const TILT = THREE.MathUtils.degToRad(57);
const TOP_DOWN = THREE.MathUtils.degToRad(89);
/** Above this camera pitch the 3D models give way to flat tokens. */
const FLAT_ABOVE = THREE.MathUtils.degToRad(76);
const MOVE_MS = 200;
const CAMERA_MS = 320;
const DRAG_THRESHOLD_PX = 8;

const COLORS = {
  frame: 0x221e28,
  trim: 0x8a6f2e,
  rim: 0x3a3440,
  gold: 0xe3bd62,
  blood: 0xc23b44,
  legal: 0x9fcf9a,
  legalEdge: 0x1d2a1c,
};

const squareX = (sq: number) => (sq & 7) - 3.5;
const squareZ = (sq: number) => 3.5 - (sq >> 3);

/** Points that must stay inside the view: the frame corners and the tops of corner pieces. */
const BOUNDS: THREE.Vector3[] = [];
for (const x of [-1, 1]) {
  for (const z of [-1, 1]) {
    BOUNDS.push(new THREE.Vector3(x * 4.7, 0, z * 4.7), new THREE.Vector3(x * 3.5, 2.3, z * 3.5));
  }
}

/** Three.js board: renders the position, animates moves and reports taps and drags. */
export class BoardView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 120);
  private readonly factory = new PieceFactory();
  private readonly pieceLayer = new THREE.Group();
  private readonly markLayer = new THREE.Group();
  private readonly pieces = new Map<number, { code: number; group: THREE.Group }>();
  private readonly tweens: Tween[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly sun = new THREE.DirectionalLight(0xfff0d8, 3);
  private readonly resizeObserver: ResizeObserver;
  private readonly marks: {
    plane: THREE.BufferGeometry;
    ring: THREE.BufferGeometry;
    selected: THREE.Material;
    lastOwn: THREE.Material;
    lastEnemy: THREE.Material;
    check: THREE.Material;
    legal: THREE.Material;
    legalEdge: THREE.Material;
  };
  private yaw = 0;
  private pitch = TILT;
  private cameraFrom = { yaw: 0, pitch: TILT };
  private cameraTo = { yaw: 0, pitch: TILT };
  private cameraStart = -1;
  private topDown = false;
  /** True while pieces are drawn as flat tokens instead of 3D models. */
  private flat = false;
  private frame = 0;
  private dirty = true;
  private pointer: { id: number; sq: number | null; x: number; y: number; dragging: boolean } | null = null;
  /** Board the current move animation ends on, or null when nothing is animating. */
  private settleTo: Int8Array | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly handlers: BoardHandlers,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.className = 'board-canvas';
    container.appendChild(canvas);

    this.scene.add(new THREE.AmbientLight(0x9a90b5, 0.7), this.sun);

    this.buildBoard();
    this.scene.add(this.markLayer, this.pieceLayer);

    const flat = (color: number, opacity: number) =>
      new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false });
    this.marks = {
      plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      ring: new THREE.RingGeometry(0.52, 0.68, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
      selected: flat(COLORS.gold, 0.5),
      lastOwn: flat(COLORS.gold, 0.16),
      lastEnemy: flat(COLORS.blood, 0.32),
      check: flat(COLORS.blood, 0.75),
      legal: flat(COLORS.legal, 1),
      legalEdge: flat(COLORS.legalEdge, 1),
    };

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerCancel);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Puts the camera behind the given side. */
  setOrientation(color: Color): void {
    this.yaw = color === WHITE ? 0 : Math.PI;
    this.cameraTo = { yaw: this.yaw, pitch: this.pitch };
    this.cameraStart = -1;
    this.placeCamera();
  }

  rotate(): void {
    this.animateCamera(this.cameraTo.yaw + Math.PI / 2, this.cameraTo.pitch);
  }

  /** Switches between the tilted view and a straight top-down view. Returns the new state. */
  toggleTopDown(): boolean {
    this.topDown = !this.topDown;
    this.animateCamera(this.cameraTo.yaw, this.topDown ? TOP_DOWN : TILT);
    return this.topDown;
  }

  /** Makes the scene match the board exactly, without animation. */
  sync(board: Int8Array): void {
    for (let sq = 0; sq < 64; sq++) {
      const current = this.pieces.get(sq);
      if (current && current.code === board[sq]) {
        current.group.position.set(squareX(sq), 0, squareZ(sq));
        continue;
      }
      if (current) this.removePiece(sq);
      if (board[sq] !== 0) this.addPiece(sq, board[sq]);
    }
    this.dirty = true;
  }

  /** Animates one move, then syncs to `boardAfter` so promotions and edge cases settle. */
  applyMove(move: Move, boardAfter: Int8Array, animate: boolean): void {
    this.settle();
    const from = moveFrom(move);
    const to = moveTo(move);
    const flag = moveFlag(move);
    const mover = this.pieces.get(from);
    if (!mover) {
      this.sync(boardAfter);
      return;
    }
    this.settleTo = boardAfter.slice();
    const whiteMoved = mover.code >> 3 === WHITE;
    this.removePiece(flag === FLAG_EN_PASSANT ? (whiteMoved ? to - 8 : to + 8) : to);
    this.slide(from, to, animate ? MOVE_MS : 0, () => this.settle());
    if (flag === FLAG_CASTLE_KING) this.slide(to + 1, to - 1, MOVE_MS);
    if (flag === FLAG_CASTLE_QUEEN) this.slide(to - 2, to + 1, MOVE_MS);
  }

  /** Ends any running move animation and snaps the scene to the board it was heading for. */
  private settle(): void {
    this.tweens.length = 0;
    if (this.settleTo) {
      const board = this.settleTo;
      this.settleTo = null;
      this.sync(board);
    }
  }

  setHighlights(h: Highlights): void {
    this.markLayer.clear();
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, sq: number, y: number, scale = 1) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(squareX(sq), y, squareZ(sq));
      mesh.scale.setScalar(scale);
      // Marks do not write depth, so later marks must be drawn after earlier ones.
      mesh.renderOrder = this.markLayer.children.length + 1;
      this.markLayer.add(mesh);
    };
    if (h.lastMove) {
      const material = h.lastMove.byPlayer ? this.marks.lastOwn : this.marks.lastEnemy;
      add(this.marks.plane, material, h.lastMove.from, 0.004);
      add(this.marks.plane, material, h.lastMove.to, 0.004);
    }
    if (h.check !== null) add(this.marks.plane, this.marks.check, h.check, 0.006);
    if (h.selected !== null) add(this.marks.plane, this.marks.selected, h.selected, 0.008);
    for (const target of h.targets) {
      if (target.capture) {
        add(this.marks.ring, this.marks.legal, target.sq, 0.01);
      } else {
        add(this.marks.plane, this.marks.legalEdge, target.sq, 0.01, 0.36);
        add(this.marks.plane, this.marks.legal, target.sq, 0.012, 0.26);
      }
    }
    // A selected piece floats above its square.
    this.pieces.forEach(({ group }, sq) => {
      const model = group.getObjectByName('model');
      if (model) model.position.y = sq === h.selected ? 0.3 : 0;
    });
    this.dirty = true;
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerCancel);
    this.factory.dispose();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(material) ? material : material ? [material] : []).forEach((m) => {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      });
    });
    Object.values(this.marks).forEach((resource) => resource.dispose());
    this.renderer.dispose();
    canvas.remove();
  }

  // ---------- scene ----------

  private buildBoard(): void {
    const texture = new THREE.CanvasTexture(createBoardTexture());
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    const squares = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: texture }),
    );
    this.scene.add(squares);

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(9.3, 0.7, 9.3),
      new THREE.MeshLambertMaterial({ color: COLORS.frame }),
    );
    slab.position.y = -0.352;
    this.scene.add(slab);

    const loop = (half: number, y: number, color: number) => {
      const points = [
        new THREE.Vector3(-half, y, -half),
        new THREE.Vector3(half, y, -half),
        new THREE.Vector3(half, y, half),
        new THREE.Vector3(-half, y, half),
      ];
      return new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color }),
      );
    };
    this.scene.add(loop(4.03, 0.004, COLORS.trim), loop(4.64, 0.004, COLORS.rim));
  }

  private addPiece(sq: number, code: number): void {
    const group = this.factory.create(code);
    group.position.set(squareX(sq), 0, squareZ(sq));
    group.userData.sq = sq;
    this.facePiece(group);
    this.pieceLayer.add(group);
    this.pieces.set(sq, { code, group });
  }

  private removePiece(sq: number): void {
    const piece = this.pieces.get(sq);
    if (!piece) return;
    this.pieceLayer.remove(piece.group);
    this.pieces.delete(sq);
    this.dirty = true;
  }

  private slide(from: number, to: number, duration: number, done?: () => void): void {
    const piece = this.pieces.get(from);
    if (!piece) {
      done?.();
      return;
    }
    this.pieces.delete(from);
    this.pieces.set(to, piece);
    piece.group.userData.sq = to;
    const target = new THREE.Vector3(squareX(to), 0, squareZ(to));
    if (duration === 0) {
      piece.group.position.copy(target);
      this.dirty = true;
      done?.();
      return;
    }
    this.tweens.push({
      object: piece.group,
      from: piece.group.position.clone(),
      to: target,
      start: performance.now(),
      duration,
      hop: 0.35,
      done,
    });
  }

  /** Turns a piece towards the camera and shows its 3D model or its flat top-view token. */
  private facePiece(group: THREE.Group): void {
    for (const part of group.children) {
      if (part.name !== 'shadow') part.rotation.y = this.yaw;
      part.visible = (part.name === 'token') === this.flat;
    }
  }

  // ---------- camera ----------

  private animateCamera(yaw: number, pitch: number): void {
    this.cameraFrom = { yaw: this.yaw, pitch: this.pitch };
    this.cameraTo = { yaw, pitch };
    this.cameraStart = performance.now();
  }

  /** Aims the camera and backs it off until the whole board fits the canvas. */
  private placeCamera(): void {
    const camera = this.camera;
    const direction = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    const target = new THREE.Vector3();
    const point = new THREE.Vector3();
    const up = new THREE.Vector3();
    const measure = (distance: number) => {
      camera.position.copy(target).addScaledVector(direction, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const bound of BOUNDS) {
        point.copy(bound).project(camera);
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minY = Math.min(minY, point.y);
        maxY = Math.max(maxY, point.y);
      }
      return { width: maxX - minX, height: maxY - minY, centerY: (minY + maxY) / 2 };
    };
    const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    let distance = 30;
    // Fit the distance, then recentre vertically. A few rounds converge.
    for (let round = 0; round < 3; round++) {
      let near = 6;
      let far = 100;
      for (let i = 0; i < 22; i++) {
        const mid = (near + far) / 2;
        const size = measure(mid);
        if (size.width <= 1.94 && size.height <= 1.94) far = mid;
        else near = mid;
      }
      distance = far;
      const { centerY } = measure(distance);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      target.addScaledVector(up, centerY * distance * halfFov);
    }
    measure(distance);
    // The light turns with the camera so pieces are shaded the same from every side:
    // brightest on top, lit on the left, in shadow on the right.
    this.sun.position.set(-5, 8, 3).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
    this.flat = this.pitch > FLAT_ABOVE;
    this.pieces.forEach(({ group }) => this.facePiece(group));
    this.dirty = true;
  }

  /**
   * Position in page coordinates of the point `height` above a square's centre.
   * For effects drawn over the board, and for automated checks.
   */
  squareToClient(sq: number, height = 0): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const point = new THREE.Vector3(squareX(sq), height, squareZ(sq)).project(this.camera);
    return { x: rect.left + ((point.x + 1) / 2) * rect.width, y: rect.top + ((1 - point.y) / 2) * rect.height };
  }

  private resize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;
    const scale = Math.min(3, Math.max(2, Math.round(width / INTERNAL_WIDTH)));
    this.renderer.setSize(Math.round(width / scale), Math.round(height / scale), false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.placeCamera();
  }

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    if (this.cameraStart >= 0) {
      const t = Math.min(1, (now - this.cameraStart) / CAMERA_MS);
      const eased = t * t * (3 - 2 * t);
      this.yaw = THREE.MathUtils.lerp(this.cameraFrom.yaw, this.cameraTo.yaw, eased);
      this.pitch = THREE.MathUtils.lerp(this.cameraFrom.pitch, this.cameraTo.pitch, eased);
      if (t === 1) this.cameraStart = -1;
      this.placeCamera();
    }
    const finished: Array<() => void> = [];
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tween = this.tweens[i];
      const t = Math.min(1, (now - tween.start) / tween.duration);
      const eased = t * t * (3 - 2 * t);
      tween.object.position.lerpVectors(tween.from, tween.to, eased);
      tween.object.position.y += Math.sin(Math.PI * t) * tween.hop;
      if (t === 1) {
        this.tweens.splice(i, 1);
        if (tween.done) finished.push(tween.done);
      }
      this.dirty = true;
    }
    // Callbacks run after the loop because they may clear the tween list.
    finished.forEach((done) => done());
    if (this.dirty) {
      this.dirty = false;
      this.renderer.render(this.scene, this.camera);
    }
  };

  // ---------- input ----------

  private aim(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
  }

  private groundPoint(event: PointerEvent): THREE.Vector3 | null {
    this.aim(event);
    return this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
  }

  /** Square under the pointer. A piece wins over the square visible behind it. */
  private pick(event: PointerEvent, ignorePieces = false): number | null {
    this.aim(event);
    if (!ignorePieces) {
      for (const hit of this.raycaster.intersectObjects(this.pieceLayer.children, true)) {
        let object: THREE.Object3D | null = hit.object;
        while (object && object.userData.sq === undefined) object = object.parent;
        if (object) return object.userData.sq as number;
      }
    }
    const point = this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
    if (!point) return null;
    const file = Math.floor(point.x + 4);
    const rank = Math.floor(4 - point.z);
    return file >= 0 && file < 8 && rank >= 0 && rank < 8 ? rank * 8 + file : null;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.pointer) return;
    // Capture keeps the drag alive when the finger leaves the canvas. It can fail if the
    // pointer has already gone, and the tap still has to register.
    try {
      this.renderer.domElement.setPointerCapture(event.pointerId);
    } catch {
      /* not capturable */
    }
    this.pointer = { id: event.pointerId, sq: this.pick(event), x: event.clientX, y: event.clientY, dragging: false };
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const pointer = this.pointer;
    if (!pointer || pointer.id !== event.pointerId || pointer.sq === null) return;
    if (!pointer.dragging) {
      const moved = Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y);
      if (moved < DRAG_THRESHOLD_PX || !this.handlers.canDrag(pointer.sq)) return;
      pointer.dragging = true;
      this.handlers.onDragStart(pointer.sq);
    }
    const piece = this.pieces.get(pointer.sq);
    const point = this.groundPoint(event);
    if (piece && point) {
      piece.group.position.set(point.x, 0.25, point.z);
      this.dirty = true;
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const pointer = this.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    this.pointer = null;
    if (pointer.sq === null) return;
    if (!pointer.dragging) {
      this.handlers.onTap(pointer.sq);
      return;
    }
    const from = pointer.sq;
    const to = this.pick(event, true);
    // Snap back first. If the drop is a legal move, applyMove takes over from here.
    this.pieces.get(from)?.group.position.set(squareX(from), 0, squareZ(from));
    this.dirty = true;
    this.handlers.onDrop(from, to);
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    const pointer = this.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    this.pointer = null;
    if (pointer.dragging && pointer.sq !== null) {
      this.pieces.get(pointer.sq)?.group.position.set(squareX(pointer.sq), 0, squareZ(pointer.sq));
      this.dirty = true;
      this.handlers.onDrop(pointer.sq, null);
    }
  };
}
