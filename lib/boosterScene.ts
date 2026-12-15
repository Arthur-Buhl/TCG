// Booster 3D (three.js, sans React) : paquet en aluminium « oreiller » aux bords sertis,
// dont la bande du haut se décolle en 3D, comme l'ouverture d'objekt-tcg.
// Chargé à la demande par components/booster/BoosterPack.tsx (import dynamique).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type BoosterScene = {
  /** Ouvre comme un clic (clavier). */
  open: () => void;
  setEnabled: (on: boolean) => void;
  /** Termine l'ouverture : la bande s'envole, la lumière sort du paquet. */
  finish: () => Promise<void>;
  /** Échec côté serveur : la bande se recolle. */
  reseal: () => void;
  dispose: () => void;
};

type Options = {
  reduce: boolean;
  /** Mention imprimée sous le titre (ex. « BOOSTER · 5 CARTES »). */
  label: string;
  /** L'utilisateur a ouvert le paquet (clic, Entrée, ou glissé suffisant) ; `progress` = part déjà déchirée (0 → 1). */
  onCommit: (progress: number) => void;
  /** La déchirure avance sous le doigt / la souris (`delta` = part de la largeur gagnée). */
  onScrub?: (delta: number) => void;
  /**
   * Cadre de référence (en px écran) : le paquet est dessiné comme si le canvas faisait exactement ce cadre.
   * Le canvas réel peut être plus grand (place pour les rayons de lumière) sans changer la taille du paquet.
   */
  frame?: () => DOMRect;
};

// Dimensions du paquet (unités three)
const W = 2.4;
const H = 3.8;
const STRIP = 0.4;   // bande du haut qui se décolle
const SEAL = 0.32;   // sertissage du bas
const SIDE = 0.1;    // sertissage des côtés
const PUFF = 0.24;   // gonflement au centre
const YB = -H / 2;
const YT = H / 2 - STRIP; // ligne de déchirure

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Dents régulières du sertissage (bords haut et bas). */
const serration = (x: number) => {
  const p = ((x / W + 0.5) * 34) % 1;
  return 0.045 * Math.abs(2 * p - 1);
};
/** Ligne de déchirure légèrement irrégulière. */
const tearZig = (x: number) => 0.022 * Math.sin(x * 31) + 0.014 * Math.sin(x * 73 + 1.7);

const sideF = (x: number) => smooth(SIDE, SIDE + 0.35, W / 2 - Math.abs(x));
const ridgeX = (x: number) => 0.007 * Math.sin(x * Math.PI * 2 * 22);
const ridgeY = (y: number) => 0.007 * Math.sin(y * Math.PI * 2 * 22);

/** Relief du corps (z ≥ 0 pour la face avant). */
function bodyZ(x: number, y: number, seed: number) {
  const sx = sideF(x);
  const s1 = smooth(0, 0.45, y - (YB + SEAL));
  const s2 = 0.18 + 0.82 * smooth(0, 0.55, YT - y);
  const dome = 1 - 0.22 * (x / (W / 2)) ** 2;
  const crinkle =
    0.007 * (Math.sin(x * 13 + y * 7 + seed) + Math.sin(-x * 9 + y * 17 + 1.3 + seed) + Math.sin(x * 23 - y * 5 + 2.1 * seed)) / 3;
  const inSeal = (1 - s1) * ridgeX(x) + (1 - sx) * s1 * ridgeY(y);
  return 0.004 + PUFF * sx * s1 * s2 * dome + crinkle * sx * s1 + Math.max(0, inSeal);
}
/** Relief de la bande : raccord avec le haut du corps, puis sertissage. */
function stripZ(x: number, y: number) {
  const join = 1 - smooth(YT, YT + 0.16, y);
  return 0.004 + PUFF * 0.18 * sideF(x) * join + Math.max(0, ridgeX(x) * (1 - join));
}

/** Grille plane déformée. `back` = face arrière (z miroir, sens des triangles inversé, UV miroir). */
function grid(nx: number, ny: number, y0: number, y1: number, z: (x: number, y: number) => number,
  edge: { bottom?: (x: number) => number; top?: (x: number) => number }, back: boolean) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = -W / 2 + (W * i) / nx;
      let y = y0 + ((y1 - y0) * j) / ny;
      if (j === 0 && edge.bottom) y += edge.bottom(x);
      if (j === ny && edge.top) y += edge.top(x);
      const zz = z(x, y);
      pos.push(x, y, back ? -zz : zz);
      uv.push(back ? 1 - i / nx : i / nx, (y - YB) / H);
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      if (back) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const SERIF = "Georgia, 'Times New Roman', serif";

function foilGold(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#8a6a2c");
  g.addColorStop(0.35, "#f3d27a");
  g.addColorStop(0.55, "#b8913f");
  g.addColorStop(0.8, "#f8e2a0");
  g.addColorStop(1, "#8a6a2c");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** Visuel imprimé du paquet (face avant ou arrière). */
function packTexture(front: boolean, label = "") {
  const cw = 1024, ch = Math.round((1024 * H) / W);
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext("2d")!;
  const k = cw / W; // px par unité
  const bg = ctx.createLinearGradient(0, 0, cw, ch);
  bg.addColorStop(0, "#2a241c");
  bg.addColorStop(0.5, "#0c0b0a");
  bg.addColorStop(1, "#1d1812");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);
  // Rayures diagonales
  ctx.save();
  ctx.strokeStyle = "rgba(184,153,90,0.09)";
  ctx.lineWidth = 10;
  for (let i = -ch; i < cw + ch; i += 34) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + ch, ch);
    ctx.stroke();
  }
  ctx.restore();
  // Sertissages dorés (haut = bande à décoller, bas, côtés)
  foilGold(ctx, 0, 0, cw, STRIP * k + 4);
  foilGold(ctx, 0, ch - SEAL * k, cw, SEAL * k);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(0, 0, SIDE * k, ch);
  ctx.fillRect(cw - SIDE * k, 0, SIDE * k, ch);
  // Pointillés de la ligne d'ouverture
  ctx.setLineDash([18, 12]);
  ctx.strokeStyle = "rgba(60,40,10,0.7)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, STRIP * k + 2);
  ctx.lineTo(cw, STRIP * k + 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cx = cw / 2;
  if (front) {
    // Cadre doré
    ctx.strokeStyle = "#c9a45a";
    ctx.lineWidth = 6;
    ctx.strokeRect(110, STRIP * k + 110, cw - 220, ch - STRIP * k - SEAL * k - 220);
    ctx.lineWidth = 2;
    ctx.strokeRect(128, STRIP * k + 128, cw - 256, ch - STRIP * k - SEAL * k - 256);
    // Sceau
    const cy = ch * 0.4;
    const ring = ctx.createRadialGradient(cx, cy, 40, cx, cy, 190);
    ring.addColorStop(0, "#3a2f1d");
    ring.addColorStop(1, "#0d0b08");
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, 185, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e0bd6a";
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 155, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#f0cf7c";
    ctx.font = `900 150px ${SERIF}`;
    ctx.fillText("✦", cx, cy + 8);
    // Titre
    ctx.font = `900 112px ${SERIF}`;
    ctx.fillStyle = "#f0cf7c";
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 12;
    ctx.fillText("CODE", cx, ch * 0.6);
    ctx.fillText("OMERTA", cx, ch * 0.6 + 120);
    ctx.shadowBlur = 0;
    // Pastille
    ctx.font = `700 40px ${SERIF}`;
    const tw = ctx.measureText(label).width + 60;
    ctx.strokeStyle = "#c9a45a";
    ctx.lineWidth = 4;
    ctx.strokeRect(cx - tw / 2, ch * 0.76 - 36, tw, 72);
    ctx.fillStyle = "#e0bd6a";
    ctx.fillText(label, cx, ch * 0.76 + 2);
  } else {
    ctx.font = `700 34px ${SERIF}`;
    ctx.fillStyle = "rgba(224,189,106,0.55)";
    for (let y = STRIP * k + 140; y < ch - SEAL * k - 60; y += 110) ctx.fillText("CODE OMERTA  ·  CODE OMERTA", cx, y);
    // Soudure verticale du dos
    foilGold(ctx, cx - 50, STRIP * k, 100, ch - STRIP * k - SEAL * k);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeCanvasTexture(w: number, h: number, fill: (u: number, v: number) => [number, number, number, number]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    // v = 0 en bas (ligne de déchirure), v = 1 en haut
    const v = 1 - y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const [r, g, b, a] = fill(u, v);
      const i = (y * w + x) * 4;
      data[i] = Math.round(r);
      data[i + 1] = Math.round(g);
      data[i + 2] = Math.round(b);
      data[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Halo doux à la base de l'ouverture (dégradé analytique sans bord dur). */
function glowTexture() {
  return makeCanvasTexture(256, 256, (u, v) => {
    const dx = u * 2 - 1;
    const dy = v * 2 - 1;
    const r = Math.hypot(dx, dy);
    if (r >= 1) return [255, 220, 140, 0];
    const a = Math.pow(1 - r, 2.4);
    const core = Math.pow(1 - r, 3.5);
    return [255, 218 + 37 * core, 130 + 118 * core, a];
  });
}

/** Ligne lumineuse douce le long de la fente d'ouverture. */
function seamTexture() {
  return makeCanvasTexture(256, 64, (u, v) => {
    const hx = Math.pow(Math.sin(Math.PI * u), 0.95);
    const dy = (v - 0.5) / 0.22;
    const hy = Math.exp(-dy * dy) * smooth(0, 0.12, v) * smooth(0, 0.12, 1 - v);
    const a = hx * hy;
    const core = Math.exp(-dy * dy * 2.5);
    return [255, 226 + 29 * core, 150 + 100 * core, a];
  });
}

/** Colonne de lumière principale, strictement verticale, fondue à la base et au sommet. */
function columnTexture() {
  return makeCanvasTexture(256, 512, (u, v) => {
    const hx = Math.pow(Math.sin(Math.PI * u), 1.35);
    const inFade = smooth(0, 0.06, v);
    const outFade = Math.pow(Math.max(0, 1 - v), 2.15);
    const a = hx * inFade * outFade;
    const core = Math.pow(Math.max(0, 1 - v), 2.6) * hx;
    return [255, 214 + 40 * core, 125 + 115 * core, a];
  });
}

/** Un rayon de lumière vertical, profil gaussien doux sans arête ni bord dur. */
function rayTexture() {
  return makeCanvasTexture(128, 512, (u, v) => {
    const dx = (u - 0.5) / 0.19;
    const hx = Math.exp(-dx * dx) * smooth(0, 0.08, u) * smooth(0, 0.08, 1 - u);
    const inFade = smooth(0, 0.07, v);
    const outFade = Math.pow(Math.max(0, 1 - v), 1.9);
    const a = hx * inFade * outFade;
    const core = Math.pow(Math.max(0, 1 - v), 2.4) * Math.exp(-dx * dx * 2);
    return [255, 224 + 31 * core, 145 + 105 * core, a];
  });
}

export function createBoosterScene(host: HTMLElement, { reduce, label, onCommit, onScrub, frame }: Options): BoosterScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.touchAction = "none"; // glissé gauche→droite = ouverture, appui long = rotation 3D
  renderer.domElement.style.cursor = "grab";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTex = pmrem.fromScene(room, 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.25, 9.6);
  camera.lookAt(0, 0.15, 0);

  const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
  key.position.set(2, 3, 5);
  scene.add(key);

  const pack = new THREE.Group();
  scene.add(pack);

  const frontTex = packTexture(true, label);
  const backTex = packTexture(false);
  const foil = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ map, metalness: 0.82, roughness: 0.3, envMapIntensity: 1.25 });
  const frontMat = foil(frontTex);
  const backMat = foil(backTex);

  const NX = 140;
  const bodyFront = grid(NX, 110, YB, YT, (x, y) => bodyZ(x, y, 0), { bottom: (x) => serration(x), top: tearZig }, false);
  const bodyBack = grid(NX, 110, YB, YT, (x, y) => bodyZ(x, y, 2.4), { bottom: (x) => serration(x), top: tearZig }, true);
  pack.add(new THREE.Mesh(bodyFront, frontMat), new THREE.Mesh(bodyBack, backMat));

  // Intérieur sombre, visible par l'ouverture
  const inner = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 2 * SIDE - 0.1, YT - YB - SEAL - 0.1),
    new THREE.MeshBasicMaterial({ color: 0x050403, side: THREE.DoubleSide }),
  );
  inner.position.y = (YT - 0.05 + YB + SEAL) / 2;
  pack.add(inner);

  // Bande du haut (déformée à chaque image)
  const stripFront = grid(NX, 14, YT, H / 2, stripZ, { bottom: tearZig, top: (x) => -serration(x) }, false);
  const stripBack = grid(NX, 14, YT, H / 2, stripZ, { bottom: tearZig, top: (x) => -serration(x) }, true);
  const stripMatF = foil(frontTex);
  const stripMatB = foil(backTex);
  stripMatF.transparent = stripMatB.transparent = true;
  const stripMeshes = [new THREE.Mesh(stripFront, stripMatF), new THREE.Mesh(stripBack, stripMatB)];
  pack.add(...stripMeshes);
  const stripBase = [stripFront, stripBack].map((g) => (g.getAttribute("position").array as Float32Array).slice());

  // Lumière verticale qui sort proprement de l'ouverture du paquet
  const glowTex = glowTexture();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  glow.position.set(0, YT + 0.12, 0.06);
  pack.add(glow);

  const seamTex = seamTexture();
  const seam = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: seamTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }),
  );
  seam.position.set(0, YT + 0.01, 0.045);
  pack.add(seam);

  const columnTex = columnTexture();
  const unitUpGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); // base à y = 0, monte droit en +Y
  const beam = new THREE.Mesh(
    unitUpGeo,
    new THREE.MeshBasicMaterial({ map: columnTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }),
  );
  beam.position.set(0, YT - 0.04, 0.002);
  pack.add(beam);

  // Faisceaux lumineux strictement verticaux répartis dans l'ouverture
  const rayTex = rayTexture();
  const openSpan = W - 2 * SIDE - 0.24;
  const RAY_COUNT = 18;
  const rays = Array.from({ length: RAY_COUNT }, (_, i) => {
    const k = i / (RAY_COUNT - 1) - 0.5; // -0,5 → 0,5
    const jitter = (Math.random() - 0.5) * (openSpan / RAY_COUNT) * 0.55;
    const x = Math.max(-openSpan / 2, Math.min(openSpan / 2, k * openSpan + jitter));
    const edgeFalloff = 1 - 0.42 * (k * 2) * (k * 2); // silhouette en cathédrale, plus haute au centre
    const isBroad = i % 3 === 1;
    const mat = new THREE.MeshBasicMaterial({
      map: rayTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0,
      color: new THREE.Color().setHSL(0.115 + Math.random() * 0.015, 0.9, 0.8 + Math.random() * 0.14),
    });
    const mesh = new THREE.Mesh(unitUpGeo, mat);
    mesh.position.set(x, YT - 0.03, 0.003 + (i % 5) * 0.0025);
    pack.add(mesh);
    return {
      mesh, mat,
      width: isBroad ? 0.18 + Math.random() * 0.14 : 0.06 + Math.random() * 0.08,
      len: (2.05 + Math.random() * 0.95) * edgeFalloff,
      speed: 1.4 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      bright: (isBroad ? 0.32 : 0.52) + Math.random() * 0.25,
    };
  });
  const innerLight = new THREE.PointLight(0xffd58a, 0, 4, 1.5);
  innerLight.position.set(0, YT - 0.1, 0.5);
  pack.add(innerLight);

  // ---------- État ----------
  let enabled = true;
  let committed = false;
  let peel = 0;        // 0 → 1 : la bande se décolle de droite à gauche
  let peelTarget = 0;
  let fly = 0;         // 0 → 1 : la bande s'envole
  let flyTarget = 0;
  let light = 0;
  let lightTarget = 0;
  let yaw = 0, pitch = 0, tYaw = 0, tPitch = 0;
  let finishResolve: (() => void) | null = null;

  type DragMode = "none" | "pending" | "tear" | "rotate";
  const HOLD_MS = 180;
  const drag: {
    mode: DragMode;
    id: number;
    x0: number;
    y0: number;
    lastX: number;
    lastY: number;
    rx0: number;
    ry0: number;
    startPeel: number;
    startYaw: number;
    startPitch: number;
    px: number;
    timer: ReturnType<typeof setTimeout> | null;
  } = {
    mode: "none", id: -1, x0: 0, y0: 0, lastX: 0, lastY: 0, rx0: 0, ry0: 0,
    startPeel: 0, startYaw: 0, startPitch: 0, px: 1, timer: null,
  };
  const clearHoldTimer = () => {
    if (drag.timer !== null) {
      clearTimeout(drag.timer);
      drag.timer = null;
    }
  };

  /** Largeur du paquet à l'écran, en px : la déchirure avance d'autant que le curseur. */
  const packWidthPx = () => {
    const a = pack.localToWorld(new THREE.Vector3(-W / 2, YT, 0)).project(camera);
    const b = pack.localToWorld(new THREE.Vector3(W / 2, YT, 0)).project(camera);
    return Math.max(40, (Math.abs(b.x - a.x) / 2) * el.getBoundingClientRect().width);
  };

  function commit() {
    if (committed || !enabled) return;
    committed = true;
    const done = peelTarget;
    peelTarget = 1;
    lightTarget = 0.65;
    tYaw = 0;
    tPitch = 0;
    onCommit(done);
  }

  function applyStrip() {
    const f = -W / 2 + peel * (W + 0.2); // front de déchirure, de gauche à droite
    const ang = 0.55;
    [stripFront, stripBack].forEach((g, k) => {
      const base = stripBase[k];
      const arr = g.getAttribute("position").array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const x = base[i], y = base[i + 1], z = base[i + 2];
        const d = f - x; // partie déjà arrachée : à gauche du front
        if (d <= 0) {
          arr[i] = x; arr[i + 1] = y; arr[i + 2] = z;
          continue;
        }
        // Courbure : rotation autour du point d'arrachement, plus forte en s'éloignant
        const a = ang * Math.min(1, d / 0.9) + 0.25 * peel;
        const dy = y - YT;
        arr[i] = f - d * Math.cos(a) + dy * Math.sin(a);
        arr[i + 1] = YT + d * Math.sin(a) + dy * Math.cos(a);
        arr[i + 2] = z + 0.22 * d * d * 0.4;
      }
      g.getAttribute("position").needsUpdate = true;
      g.computeVertexNormals();
    });
  }

  // ---------- Pointeur ----------
  const el = renderer.domElement;
  const startRotate = (x: number, y: number) => {
    drag.mode = "rotate";
    drag.rx0 = x;
    drag.ry0 = y;
    drag.startYaw = yaw;
    drag.startPitch = pitch;
    el.style.cursor = "grabbing";
  };
  const onDown = (e: PointerEvent) => {
    if (committed) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Seul un appui sur le paquet (pas sur la zone de lumière autour) démarre l'interaction
    const fr = frameRect();
    if (e.clientX < fr.left || e.clientX > fr.right || e.clientY < fr.top || e.clientY > fr.bottom) return;
    clearHoldTimer();
    drag.id = e.pointerId;
    drag.x0 = drag.lastX = e.clientX;
    drag.y0 = drag.lastY = e.clientY;
    drag.startPeel = peel;
    drag.px = packWidthPx();
    try { el.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
    if (!enabled) {
      // Paquet en recharge : on peut quand même le faire tourner pour l'observer
      startRotate(e.clientX, e.clientY);
      return;
    }
    drag.mode = "pending";
    drag.timer = setTimeout(() => {
      drag.timer = null;
      if (drag.mode === "pending") {
        startRotate(drag.lastX, drag.lastY);
        try { navigator.vibrate?.(10); } catch { /* optionnel */ }
      }
    }, HOLD_MS);
  };
  const onMove = (e: PointerEvent) => {
    const r = frameRect();
    const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5));
    const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
    if (drag.mode === "none" || drag.id !== e.pointerId) {
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      el.style.cursor = inside && !committed ? "grab" : "default";
      if (!committed && e.pointerType === "mouse") {
        tYaw = nx * 0.75;
        tPitch = ny * 0.35;
      }
      return;
    }
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;

    if (drag.mode === "pending") {
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (Math.hypot(dx, dy) <= 10) return;
      clearHoldTimer();
      // Geste net de gauche vers la droite : déchirer le booster ; sinon : tourner le booster
      if (dx > 6 && dx > Math.abs(dy) * 0.85) {
        drag.mode = "tear";
        tYaw = 0;
        tPitch = 0;
      } else {
        startRotate(e.clientX, e.clientY);
        return;
      }
    }

    if (drag.mode === "rotate") {
      const ddx = e.clientX - drag.rx0;
      const ddy = e.clientY - drag.ry0;
      tYaw = drag.startYaw + (ddx / drag.px) * Math.PI * 1.6;
      tPitch = Math.max(-0.85, Math.min(0.85, drag.startPitch + (ddy / drag.px) * Math.PI * 0.9));
      return;
    }

    // Mode "tear" : glisser de gauche à droite déchire le haut du paquet (revenir en arrière recolle)
    const dx = e.clientX - drag.x0;
    const prev = peelTarget;
    peelTarget = Math.min(1, Math.max(0, drag.startPeel + dx / drag.px));
    if (peelTarget > prev) onScrub?.(peelTarget - prev);
    tYaw = 0;
    tPitch = 0;
    if (peelTarget >= 1) {
      drag.mode = "none";
      commit();
    }
  };
  const onUp = (e: PointerEvent) => {
    if (drag.mode === "none" || drag.id !== e.pointerId) return;
    clearHoldTimer();
    const mode = drag.mode;
    drag.mode = "none";
    el.style.cursor = !committed ? "grab" : "default";
    if (mode === "tear") {
      if (peelTarget > 0.55) commit();
      else peelTarget = 0;
    } else if (mode === "rotate") {
      // Ramène le paquet de face par le chemin le plus court
      yaw = ((yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      tYaw = 0;
      tPitch = 0;
    }
    // En mode "pending" (appui simple rapide) : ne déclenche pas l'ouverture (geste gauche→droite requis)
  };
  const onLeave = () => {
    if (drag.mode === "none") { tYaw = 0; tPitch = 0; }
  };
  const onContextMenu = (e: MouseEvent) => e.preventDefault();
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  el.addEventListener("pointerleave", onLeave);
  el.addEventListener("contextmenu", onContextMenu);

  // ---------- Taille ----------
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    const f = frame?.();
    if (f && f.width && f.height) {
      // Le paquet garde la taille qu'il aurait dans le cadre ; le canvas plus grand laisse de la place autour
      const hr = host.getBoundingClientRect();
      const sx = w / hr.width, sy = h / hr.height;
      camera.aspect = f.width / f.height;
      camera.setViewOffset(f.width * sx, f.height * sy, (hr.left - f.left) * sx, (hr.top - f.top) * sy, w, h);
    } else {
      camera.aspect = w / h;
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
  };
  /** Rectangle de référence du paquet (le cadre s'il existe, sinon tout le canvas). */
  const frameRect = () => frame?.() ?? el.getBoundingClientRect();
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ---------- Boucle ----------
  const clock = new THREE.Clock();
  let raf = 0;
  const approach = (v: number, t: number, speed: number, dt: number) => v + (t - v) * Math.min(1, dt * speed);
  let lastFrame = "";
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    // Le cadre peut changer sans que le canvas change de taille (mise en page, police chargée…) : on suit
    if (frame) {
      const f = frame(), hr = host.getBoundingClientRect();
      const sig = `${Math.round(f.width)}:${Math.round(f.height)}:${Math.round(hr.left - f.left)}:${Math.round(hr.top - f.top)}:${Math.round(hr.width)}`;
      if (sig !== lastFrame) { lastFrame = sig; resize(); }
    }
    const t = clock.elapsedTime;

    const prevPeel = peel;
    peel = approach(peel, peelTarget, drag.mode === "tear" ? 18 : committed ? 4.2 : 7, dt);
    if (Math.abs(peel - peelTarget) < 0.002) peel = peelTarget;
    fly = approach(fly, flyTarget, 3.2, dt);
    // La lumière filtre déjà pendant qu'on déchire, puis éclate à l'ouverture
    light = approach(light, Math.max(lightTarget, peel * 0.55), 5, dt);
    if (peel !== prevPeel || peel > 0) applyStrip();

    if (finishResolve && fly > 0.97) {
      finishResolve();
      finishResolve = null;
    }

    // Bande qui s'envole
    const sm = [stripMatF, stripMatB];
    const ox = -fly * 1.4, oy = fly * 1.1;
    stripMeshes.forEach((m) => {
      m.position.set(ox, oy, fly * 0.8);
      m.rotation.z = -fly * 0.5;
    });
    sm.forEach((m) => (m.opacity = 1 - smooth(0.4, 1, fly)));

    // Lumière verticale (suit la partie déjà déchirée, puis jaillit droit vers le haut)
    const pulse = reduce ? 1 : 1 + 0.045 * Math.sin(t * 7);
    const openFrac = committed ? Math.max(peel, 0.25) : peel;
    const maxOpenW = W - 2 * SIDE - 0.06;
    const openW = Math.max(0.08, maxOpenW * openFrac);
    const openCenterX = -maxOpenW / 2 + openW / 2;

    // Halo doux au niveau de l'ouverture
    (glow.material as THREE.SpriteMaterial).opacity = Math.min(0.85, light * 0.85) * smooth(0.02, 0.25, openFrac);
    glow.position.x = openCenterX;
    glow.scale.set((0.9 + openFrac * 1.4 + light * 0.9) * pulse, (0.45 + light * 0.75) * pulse, 1);

    // Ligne lumineuse dans la fente de déchirure
    (seam.material as THREE.MeshBasicMaterial).opacity = Math.min(1, light * 1.25) * smooth(0.01, 0.12, openFrac);
    seam.position.x = openCenterX;
    seam.scale.set(openW * 1.08, (0.16 + light * 0.26) * pulse, 1);

    // Colonne de lumière principale, parfaitement verticale
    (beam.material as THREE.MeshBasicMaterial).opacity = smooth(0.05, 1, light) * 0.72 * smooth(0.02, 0.2, openFrac);
    beam.position.x = openCenterX;
    beam.scale.set(openW * (0.96 + light * 0.14), (0.6 + light * 2.15) * pulse, 1);

    // Faisceaux verticaux internes (rotation.z = 0, aucune inclinaison)
    for (const r of rays) {
      const flick = reduce ? 1 : 0.82 + 0.18 * Math.sin(t * r.speed + r.phase);
      const lx = (r.mesh.position.x + W / 2) / W;
      const born = committed ? smooth(lx - 0.08, lx + 0.06, Math.max(peel, light)) : smooth(lx - 0.08, lx + 0.06, peel);
      const grow = smooth(0, 1, light) * born;
      r.mat.opacity = Math.min(1, light * 1.25) * born * r.bright * flick;
      r.mesh.scale.set(
        r.width * (0.8 + light * 0.35),
        Math.max(0.001, r.len * (0.28 + 0.72 * grow) * (0.94 + 0.06 * flick)),
        1,
      );
      r.mesh.rotation.z = 0;
    }
    innerLight.position.x = openCenterX;
    innerLight.intensity = light * 14;

    // Inclinaison + flottement
    const rotating = drag.mode === "rotate";
    const rotSpeed = rotating ? 14 : 6;
    const idleYaw = reduce || rotating || committed ? 0 : Math.sin(t * 0.6) * 0.1;
    yaw = approach(yaw, tYaw + idleYaw, rotSpeed, dt);
    pitch = approach(pitch, tPitch, rotSpeed, dt);
    pack.rotation.set(pitch, yaw, 0);
    pack.position.y = reduce ? 0 : Math.sin(t * 1.3) * 0.06;
    if (committed && !reduce && fly < 0.05) pack.position.x = Math.sin(t * 60) * 0.012 * light;
    key.position.x = 2 + Math.sin(t * 0.7) * 1.5;

    renderer.render(scene, camera);
  };
  tick();

  return {
    open: commit,
    setEnabled(on) {
      enabled = on;
      el.style.cursor = "grab";
    },
    finish() {
      peelTarget = 1;
      flyTarget = 1;
      lightTarget = 1;
      if (reduce) { peel = 1; fly = 1; light = 1; }
      return new Promise((r) => {
        finishResolve = r;
        // Sécurité : si l'animation est mise en pause (onglet en arrière-plan, économie d'énergie), on termine quand même
        setTimeout(() => {
          if (finishResolve !== r) return;
          peel = peelTarget; fly = 1; light = 1;
          finishResolve = null;
          r();
        }, 1800);
      });
    },
    reseal() {
      committed = false;
      peelTarget = 0;
      flyTarget = 0;
      lightTarget = 0;
    },
    dispose() {
      clearHoldTimer();
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("contextmenu", onContextMenu);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
          o.geometry.dispose();
          const m = o.material as THREE.Material;
          m.dispose();
        }
      });
      [frontTex, backTex, glowTex, seamTex, columnTex, rayTex, envTex].forEach((t) => t.dispose());
      unitUpGeo.dispose();
      rays.forEach((r) => r.mat.dispose());
      room.dispose?.();
      pmrem.dispose();
      renderer.dispose();
      el.remove();
    },
  };
}
