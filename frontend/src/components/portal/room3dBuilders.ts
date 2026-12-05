import * as THREE from 'three';

export type RoomVisualState = 'allocated' | 'maintenance' | 'other' | 'available';

export interface Room3DBuildOptions {
  code: string;
  type: string;
  widthM: number;
  depthM: number;
  heightM: number;
  state: RoomVisualState;
  isHovered: boolean;
  allocatedWhileMaint?: boolean;
}

interface Palette {
  wall: number;
  furniture: number;
  accent: number;
  screen: number;
  edge: number;
  ring: number;
  canopy: number;
  opacity: number;
}

function getPalette(state: RoomVisualState, isHovered: boolean): Palette {
  switch (state) {
    case 'allocated':
      return {
        wall: isHovered ? 0x008a36 : 0x00752e,
        furniture: isHovered ? 0x10b981 : 0x059669,
        accent: 0x004d1e,
        screen: 0xeaf6ee,
        edge: 0x003314,
        ring: 0x00752e,
        canopy: 0x00752e,
        opacity: 0.96,
      };
    case 'other':
      return {
        wall: isHovered ? 0x38bdf8 : 0x0284c7,
        furniture: 0x7dd3fc,
        accent: 0x0369a1,
        screen: 0xe0f2fe,
        edge: 0x075985,
        ring: 0x0284c7,
        canopy: 0x0284c7,
        opacity: 0.8,
      };
    case 'maintenance':
      return {
        wall: 0xd97706,
        furniture: 0xdc220b,
        accent: 0xf59e0b,
        screen: 0xdc220b,
        edge: isHovered ? 0xdc220b : 0xd97706,
        ring: 0xdc220b,
        canopy: 0xd97706,
        opacity: 0.9,
      };
    case 'available':
    default:
      return {
        wall: isHovered ? 0x94a3b8 : 0xcbd5e1,
        furniture: isHovered ? 0x64748b : 0x94a3b8,
        accent: 0x64748b,
        screen: 0xf8fafc,
        edge: isHovered ? 0x1d1d1f : 0x64748b,
        ring: isHovered ? 0x1d1d1f : 0xcbd5e1,
        canopy: 0xcbd5e1,
        opacity: 0.85,
      };
  }
}

/**
 * Adds either a solid architectural part (with crisp edges) or a hollow 3D wireframe part
 * when the room is under maintenance ("مش مملوءة").
 */
function addPart(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  pos: [number, number, number],
  color: number,
  edgeColor: number,
  hollow: boolean,
  opacity = 1,
  rotY = 0
): void {
  if (!hollow) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.42,
      metalness: 0.06,
      transparent: opacity < 1,
      opacity,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rotY !== 0) mesh.rotation.y = rotY;
    group.add(mesh);
  }

  const edgesGeo = new THREE.EdgesGeometry(geometry);
  const edgeMat = new THREE.LineBasicMaterial({
    color: hollow ? color : edgeColor,
    transparent: true,
    opacity: hollow ? 0.95 : 0.85,
  });
  const wire = new THREE.LineSegments(edgesGeo, edgeMat);
  wire.position.set(pos[0], pos[1], pos[2]);
  if (rotY !== 0) wire.rotation.y = rotY;
  group.add(wire);

  // When hollow, dispose the unused base geometry since EdgesGeometry copied its segments
  if (hollow) {
    geometry.dispose();
  }
}

/**
 * Builds an architectural 3D Amphitheater (tier-stepped seating + stage/screen + cutaway shell).
 */
function buildAmphitheater(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  p: Palette,
  hollow: boolean,
  filledState: boolean
): void {
  const wallT = 0.7;
  const wallH = h * (filledState ? 0.92 : 0.7);

  // Floor base
  addPart(group, new THREE.BoxGeometry(w, 0.5, d), [0, 0.25, 0], p.accent, p.edge, hollow, p.opacity);

  // Back wall (tall) + side stepped walls (angled cutaway look so tiers are visible from front/top)
  addPart(
    group,
    new THREE.BoxGeometry(w, wallH, wallT),
    [0, wallH / 2 + 0.5, -d / 2 + wallT / 2],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(wallT, wallH * 0.78, d),
    [-w / 2 + wallT / 2, (wallH * 0.78) / 2 + 0.5, 0],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(wallT, wallH * 0.78, d),
    [w / 2 - wallT / 2, (wallH * 0.78) / 2 + 0.5, 0],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  // Low front parapet wall
  addPart(
    group,
    new THREE.BoxGeometry(w, wallH * 0.34, wallT),
    [0, (wallH * 0.34) / 2 + 0.5, d / 2 - wallT / 2],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );

  // 4 Stepped Amphitheater Seating Tiers (rising from front +Z toward back -Z)
  const tierCount = 4;
  const usableW = w - wallT * 3;
  const usableD = d * 0.62;
  const tierDepth = usableD / tierCount;
  for (let i = 0; i < tierCount; i += 1) {
    const tierH = 1.3 + i * (h * 0.14);
    const tierZ = d * 0.12 - i * tierDepth;
    // Left & right seating blocks with central aisle gap
    const wingW = usableW * 0.44;
    addPart(
      group,
      new THREE.BoxGeometry(wingW, tierH, tierDepth * 0.86),
      [-usableW * 0.27, tierH / 2 + 0.5, tierZ],
      p.furniture,
      p.edge,
      hollow,
      p.opacity
    );
    addPart(
      group,
      new THREE.BoxGeometry(wingW, tierH, tierDepth * 0.86),
      [usableW * 0.27, tierH / 2 + 0.5, tierZ],
      p.furniture,
      p.edge,
      hollow,
      p.opacity
    );
  }

  // Front Stage Podium + Projection Screen
  addPart(
    group,
    new THREE.BoxGeometry(w * 0.48, 1.0, d * 0.14),
    [0, 1.0, d * 0.36],
    p.accent,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(w * 0.38, wallH * 0.3, 0.35),
    [0, wallH * 0.32 + 0.8, d / 2 - wallT - 0.3],
    p.screen,
    p.edge,
    hollow,
    p.opacity
  );

  // Roof beams / Canopy when allocated (gives "filled" architectural completeness while keeping interior visible)
  if (filledState && !hollow) {
    const beamCount = 3;
    for (let i = 0; i < beamCount; i += 1) {
      const bz = -d * 0.32 + i * (d * 0.32);
      addPart(
        group,
        new THREE.BoxGeometry(w + 0.4, 0.55, 0.7),
        [0, wallH + 0.6, bz],
        p.accent,
        p.edge,
        false,
        0.95
      );
    }
    const canopyGeo = new THREE.BoxGeometry(w - 0.8, 0.25, d - 0.8);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: p.canopy,
      transparent: true,
      opacity: 0.34,
      roughness: 0.2,
    });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, wallH + 0.95, 0);
    group.add(canopy);
  } else if (hollow) {
    // Wireframe roof perimeter for hollow maintenance amphitheater
    addPart(
      group,
      new THREE.BoxGeometry(w, 0.5, d),
      [0, wallH + 0.6, 0],
      p.wall,
      p.edge,
      true
    );
  }
}

/**
 * Builds an architectural 3D Classroom (Salle TD: walls + windows + blackboard + student desk rows).
 */
function buildClassroomTD(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  p: Palette,
  hollow: boolean,
  filledState: boolean
): void {
  const wallT = 0.55;
  const wallH = h * (filledState ? 0.9 : 0.68);

  // Floor slab
  addPart(group, new THREE.BoxGeometry(w, 0.45, d), [0, 0.22, 0], p.accent, p.edge, hollow, p.opacity);

  // Back wall (with whiteboard) + Side walls + Low front cutaway sill
  addPart(
    group,
    new THREE.BoxGeometry(w, wallH, wallT),
    [0, wallH / 2 + 0.45, -d / 2 + wallT / 2],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(wallT, wallH * 0.85, d),
    [-w / 2 + wallT / 2, (wallH * 0.85) / 2 + 0.45, 0],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(wallT, wallH * 0.85, d),
    [w / 2 - wallT / 2, (wallH * 0.85) / 2 + 0.45, 0],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(w, wallH * 0.3, wallT),
    [0, (wallH * 0.3) / 2 + 0.45, d / 2 - wallT / 2],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );

  // Front Whiteboard on -Z wall + Teacher Desk
  addPart(
    group,
    new THREE.BoxGeometry(w * 0.54, wallH * 0.36, 0.28),
    [0, wallH * 0.56 + 0.45, -d / 2 + wallT + 0.18],
    p.screen,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(w * 0.24, 1.15, d * 0.11),
    [w * 0.18, 1.02, -d / 2 + d * 0.2],
    p.accent,
    p.edge,
    hollow,
    p.opacity
  );

  // 3 rows x 2 columns of Student Desks
  const rows = 3;
  const cols = 2;
  const deskW = w * 0.31;
  const deskD = d * 0.12;
  const deskH = 1.05;
  for (let r = 0; r < rows; r += 1) {
    const dz = -d * 0.08 + r * (d * 0.22);
    for (let c = 0; c < cols; c += 1) {
      const dx = c === 0 ? -w * 0.21 : w * 0.21;
      addPart(
        group,
        new THREE.BoxGeometry(deskW, deskH, deskD),
        [dx, deskH / 2 + 0.45, dz],
        p.furniture,
        p.edge,
        hollow,
        p.opacity
      );
    }
  }

  // Translucent emerald canopy & cornice beams when selected/filled
  if (filledState && !hollow) {
    addPart(
      group,
      new THREE.BoxGeometry(w + 0.3, 0.45, 0.6),
      [0, wallH + 0.5, -d * 0.15],
      p.accent,
      p.edge,
      false,
      0.95
    );
    addPart(
      group,
      new THREE.BoxGeometry(w + 0.3, 0.45, 0.6),
      [0, wallH + 0.5, d * 0.2],
      p.accent,
      p.edge,
      false,
      0.95
    );
    const canopyGeo = new THREE.BoxGeometry(w - 0.6, 0.2, d - 0.6);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: p.canopy,
      transparent: true,
      opacity: 0.34,
      roughness: 0.2,
    });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, wallH + 0.8, 0);
    group.add(canopy);
  } else if (hollow) {
    addPart(
      group,
      new THREE.BoxGeometry(w, 0.4, d),
      [0, wallH + 0.5, 0],
      p.wall,
      p.edge,
      true
    );
  }
}

/**
 * Builds an architectural 3D Computer / Science Lab (Salle TP / Labo: workbenches + PC monitors + server rack).
 */
function buildLabTP(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  p: Palette,
  hollow: boolean,
  filledState: boolean
): void {
  const wallT = 0.55;
  const wallH = h * (filledState ? 0.92 : 0.7);

  // Floor slab
  addPart(group, new THREE.BoxGeometry(w, 0.45, d), [0, 0.22, 0], p.accent, p.edge, hollow, p.opacity);

  // Lab perimeter walls
  addPart(
    group,
    new THREE.BoxGeometry(w, wallH, wallT),
    [0, wallH / 2 + 0.45, -d / 2 + wallT / 2],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(wallT, wallH * 0.85, d),
    [-w / 2 + wallT / 2, (wallH * 0.85) / 2 + 0.45, 0],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(wallT, wallH * 0.85, d),
    [w / 2 - wallT / 2, (wallH * 0.85) / 2 + 0.45, 0],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(w, wallH * 0.3, wallT),
    [0, (wallH * 0.3) / 2 + 0.45, d / 2 - wallT / 2],
    p.wall,
    p.edge,
    hollow,
    p.opacity
  );

  // Front Smartboard + Server/Switch Cabinet
  addPart(
    group,
    new THREE.BoxGeometry(w * 0.46, wallH * 0.34, 0.28),
    [-w * 0.08, wallH * 0.55 + 0.45, -d / 2 + wallT + 0.18],
    p.screen,
    p.edge,
    hollow,
    p.opacity
  );
  addPart(
    group,
    new THREE.BoxGeometry(1.4, wallH * 0.58, 1.2),
    [w * 0.34, (wallH * 0.58) / 2 + 0.45, -d / 2 + wallT + 0.8],
    p.accent,
    p.edge,
    hollow,
    p.opacity
  );

  // 2 Long Lab Workbenches running North-South with 3D PC Monitors on top
  const benchW = w * 0.2;
  const benchD = d * 0.56;
  const benchH = 1.1;
  const benchXs = [-w * 0.24, w * 0.24];
  for (const bx of benchXs) {
    addPart(
      group,
      new THREE.BoxGeometry(benchW, benchH, benchD),
      [bx, benchH / 2 + 0.45, d * 0.08],
      p.furniture,
      p.edge,
      hollow,
      p.opacity
    );
    // 3 PC Monitors per bench
    for (let m = -1; m <= 1; m += 1) {
      const mz = d * 0.08 + m * (benchD * 0.3);
      addPart(
        group,
        new THREE.BoxGeometry(0.45, 0.9, 1.15),
        [bx, benchH + 0.9, mz],
        p.screen,
        p.edge,
        hollow,
        p.opacity
      );
    }
  }

  // Lab canopy + skylight ribs when selected/filled
  if (filledState && !hollow) {
    addPart(
      group,
      new THREE.BoxGeometry(w + 0.3, 0.45, 0.6),
      [0, wallH + 0.5, -d * 0.12],
      p.accent,
      p.edge,
      false,
      0.95
    );
    addPart(
      group,
      new THREE.BoxGeometry(w + 0.3, 0.45, 0.6),
      [0, wallH + 0.5, d * 0.22],
      p.accent,
      p.edge,
      false,
      0.95
    );
    const canopyGeo = new THREE.BoxGeometry(w - 0.6, 0.2, d - 0.6);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: p.canopy,
      transparent: true,
      opacity: 0.34,
      roughness: 0.2,
    });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, wallH + 0.8, 0);
    group.add(canopy);
  } else if (hollow) {
    addPart(
      group,
      new THREE.BoxGeometry(w, 0.4, d),
      [0, wallH + 0.5, 0],
      p.wall,
      p.edge,
      true
    );
  }
}

/**
 * Builds the complete 3D architectural room group + invisible raycast pick box.
 */
export function createArchitecturalRoom3D(opts: Room3DBuildOptions): {
  group: THREE.Group;
  pickTarget: THREE.Mesh;
} {
  const { code, type, widthM, depthM, heightM, state, isHovered, allocatedWhileMaint } = opts;
  const hollow = state === 'maintenance';
  const filledState = state === 'allocated';
  const palette = getPalette(state, isHovered);

  const group = new THREE.Group();
  const roomType = type.toUpperCase();

  if (roomType === 'AMPHI') {
    buildAmphitheater(group, widthM, depthM, heightM, palette, hollow, filledState);
  } else if (roomType === 'TP') {
    buildLabTP(group, widthM, depthM, heightM, palette, hollow, filledState);
  } else {
    buildClassroomTD(group, widthM, depthM, heightM, palette, hollow, filledState);
  }

  // Ground selection / maintenance perimeter ring
  const padW = widthM * 0.56;
  const padD = depthM * 0.56;
  const ringPts = [
    new THREE.Vector3(-padW, 0.28, -padD),
    new THREE.Vector3(padW, 0.28, -padD),
    new THREE.Vector3(padW, 0.28, padD),
    new THREE.Vector3(-padW, 0.28, padD),
  ];
  const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const ringMat = new THREE.LineBasicMaterial({
    color: palette.ring,
    transparent: true,
    opacity: state === 'allocated' || state === 'maintenance' || isHovered ? 0.98 : 0.45,
  });
  group.add(new THREE.LineLoop(ringGeo, ringMat));

  // If maintenance AND allocated, show subtle emerald indicator ring above the hollow hall
  if (hollow && allocatedWhileMaint) {
    const badgeGeo = new THREE.RingGeometry(1.8, 3.0, 16);
    const badgeMat = new THREE.MeshBasicMaterial({
      color: 0x00752e,
      side: THREE.DoubleSide,
    });
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.rotation.x = -Math.PI / 2;
    badge.position.y = heightM * 0.95 + 1.2;
    group.add(badge);
  }

  // Dedicated invisible bounding box for accurate & instant hover/click raycasting
  const pickH = Math.max(heightM * 0.95, 6);
  const pickGeo = new THREE.BoxGeometry(widthM * 1.04, pickH, depthM * 1.04);
  const pickMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const pickTarget = new THREE.Mesh(pickGeo, pickMat);
  pickTarget.position.y = pickH / 2;
  pickTarget.userData = { roomCode: code };
  group.add(pickTarget);

  return { group, pickTarget };
}
