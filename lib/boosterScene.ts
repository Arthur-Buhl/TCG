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
  /** Fait glisser le paquet vide vers le bas pendant que les cartes sortent par le haut. */
  dropWrapper: () => Promise<void>;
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
const STRIP = 0.36;  // bande du haut qui se décolle (sertissage supérieur)
const SEAL = 0.32;   // sertissage du bas
const SIDE = 0.04;   // marge fine sur les côtés
const PUFF = 0.105;  // épaisseur fine et tendue façon vrai booster Pokémon
const YB = -H / 2;
const YT = H / 2 - STRIP; // ligne de déchirure

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Ligne de déchirure légèrement irrégulière, propre une fois scellée. */
const tearZig = (x: number) => 0.011 * Math.sin(x * 29) + 0.006 * Math.sin(x * 67 + 1.7);

/** Profil transversal façon booster Pokémon : large plateau plat pour les cartes, bords biseautés courts. */
const sideF = (x: number) => {
  const edge = smooth(SIDE, SIDE + 0.24, W / 2 - Math.abs(x));
  return Math.pow(edge, 0.75);
};
/** Micro-rainures verticales très fines réservées aux bandes de sertissage haut/bas. */
const crimpX = (x: number) => 0.002 * Math.sin(x * Math.PI * 2 * 28);

/** Relief du corps (z ≥ 0 pour la face avant) : fin, plat au centre, bords propres. */
function bodyZ(x: number, y: number, isBack = false) {
  const sx = sideF(x);
  const s1 = smooth(0, 0.30, y - (YB + SEAL));
  const s2 = 0.14 + 0.86 * smooth(0, 0.32, YT - y);
  // Large plateau plat au centre (pile de 5 cartes) avec léger bombé naturel
  const nx = x / (W / 2);
  const dome = 1 - 0.08 * nx * nx * nx * nx;
  const bottomCrimp = (1 - smooth(YB + SEAL - 0.03, YB + SEAL + 0.05, y)) * crimpX(x);
  // Léger relief de la soudure verticale au dos du booster Pokémon
  const backFin = isBack ? 0.011 * s1 * smooth(0, 0.2, YT - y) * smooth(0.14, 0.04, Math.abs(x)) : 0;
  return 0.004 + PUFF * sx * s1 * s2 * dome + bottomCrimp + backFin;
}
/** Relief de la bande du haut : raccord fluide avec le corps, puis sertissage plat. */
function stripZ(x: number, y: number) {
  const join = 1 - smooth(YT, YT + 0.11, y);
  const topCrimp = smooth(YT + 0.05, YT + 0.13, y) * crimpX(x);
  return 0.004 + PUFF * 0.14 * sideF(x) * join + topCrimp;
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
const SANS = "system-ui, -apple-system, 'Segoe UI', sans-serif";

function foilGold(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, crimp = false) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h * 0.35);
  g.addColorStop(0, "#7c5e24");
  g.addColorStop(0.22, "#dfb965");
  g.addColorStop(0.45, "#f7e2a4");
  g.addColorStop(0.62, "#b88e3d");
  g.addColorStop(0.84, "#edd084");
  g.addColorStop(1, "#7c5e24");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  if (crimp) {
    // Fines stries verticales satinées façon sertissage de booster Pokémon
    ctx.save();
    for (let sx = x; sx < x + w; sx += 14) {
      ctx.fillStyle = "rgba(255,248,220,0.16)";
      ctx.fillRect(sx, y, 4, h);
      ctx.fillStyle = "rgba(45,30,8,0.18)";
      ctx.fillRect(sx + 6, y, 3, h);
    }
    // Liseré brillant en bordure du sertissage
    const edge = ctx.createLinearGradient(0, y, 0, y + h);
    edge.addColorStop(0, "rgba(255,246,214,0.32)");
    edge.addColorStop(0.15, "rgba(255,255,255,0)");
    edge.addColorStop(0.85, "rgba(0,0,0,0)");
    edge.addColorStop(1, "rgba(20,12,4,0.35)");
    ctx.fillStyle = edge;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStar4(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const rad = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Carte de rugosité : corps imprimé satiné (pas miroir), bandes de sertissage métalliques légèrement plus brillantes. */
function packRoughnessTexture() {
  const cw = 256, ch = Math.round((256 * H) / W);
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext("2d")!;
  const k = cw / W;
  // Corps satiné façon encre sur mylar Pokémon (roughness ~0.35)
  ctx.fillStyle = "rgb(90,90,90)";
  ctx.fillRect(0, 0, cw, ch);
  // Bandes de sertissage légèrement plus métalliques (roughness ~0.26)
  ctx.fillStyle = "rgb(66,66,66)";
  ctx.fillRect(0, 0, cw, STRIP * k);
  ctx.fillRect(0, ch - SEAL * k, cw, SEAL * k);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Normal map procédurale : très légers plis de tension près des sertissages + grain mylar subtil (évite l'aspect plastique trop lisse). */
function packNormalTexture() {
  const w = 256, h = 384;
  const heights = new Float32Array(w * h);
  const topFrac = STRIP / H;
  const botFrac = SEAL / H;

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 = haut, 1 = bas
    const inTop = v < topFrac;
    const inBot = v > 1 - botFrac;
    // Zone de tension douce juste sous le sertissage haut et juste au-dessus du sertissage bas
    const nearTop = Math.exp(-Math.pow((v - topFrac - 0.06) / 0.09, 2));
    const nearBot = Math.exp(-Math.pow((v - (1 - botFrac) + 0.06) / 0.09, 2));
    const tension = nearTop + nearBot;
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const cx = u - 0.5;
      let val = 0;
      if (inTop || inBot) {
        // Stries verticales nettes du sertissage thermique
        val = 0.45 * Math.sin(u * Math.PI * 2 * 38);
      } else {
        // Micro-ondulations organiques très légères (plis de tension du film mylar)
        const crease =
          0.55 * Math.sin(cx * 26 + v * 9 + 0.7 * Math.sin(v * 14)) +
          0.35 * Math.sin(-cx * 41 + v * 17 + 1.3) +
          0.25 * Math.sin(cx * 15 - v * 23);
        // Très faible ondulation douce sur le corps pour casser le reflet trop "CG"
        const softWave =
          0.16 * Math.sin(u * 11 + v * 7) +
          0.12 * Math.sin(-u * 17 + v * 13 + 2.1);
        val = crease * tension * 0.55 + softWave;
      }
      heights[y * w + x] = val;
    }
  }

  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const strength = 2.2;
  for (let y = 0; y < h; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(w - 1, x + 1);
      const dx = (heights[y * w + xp] - heights[y * w + xm]) * strength;
      const dy = (heights[yp * w + x] - heights[ym * w + x]) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

let boosterLogoImg: HTMLImageElement | null = null;
let onBoosterLogoLoaded: (() => void) | null = null;

function ensureBoosterLogo() {
  if (boosterLogoImg || typeof Image === "undefined") return;
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    onBoosterLogoLoaded?.();
  };
  img.src = "/logo.webp";
  boosterLogoImg = img;
}
if (typeof Image !== "undefined") ensureBoosterLogo();

/** Visuel imprimé du paquet (face avant ou arrière) : esthétique prestige lisse façon booster Pokémon. */
function packTexture(front: boolean, label = "") {
  const cw = 1024, ch = Math.round((1024 * H) / W);
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext("2d")!;
  const k = cw / W; // px par unité
  const topY = STRIP * k;
  const botY = ch - SEAL * k;
  const cx = cw / 2;

  // Fond obsidienne profond avec aura dorée douce au centre
  const bg = ctx.createLinearGradient(0, topY, cw, botY);
  bg.addColorStop(0, "#17141f");
  bg.addColorStop(0.42, "#0d0c12");
  bg.addColorStop(0.75, "#141118");
  bg.addColorStop(1, "#1e1710");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);

  if (front) {
    const cy = topY + (botY - topY) * 0.36;

    // Halo radial chaleureux derrière le sceau
    const aura = ctx.createRadialGradient(cx, cy, 30, cx, cy, cw * 0.62);
    aura.addColorStop(0, "rgba(246,210,122,0.34)");
    aura.addColorStop(0.32, "rgba(196,148,62,0.16)");
    aura.addColorStop(0.68, "rgba(92,68,36,0.05)");
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, topY, cw, botY - topY);

    // Rayons géométriques très fins émanant du sceau (style édition collector)
    ctx.save();
    ctx.beginPath();
    ctx.rect(56, topY + 24, cw - 112, botY - topY - 48);
    ctx.clip();
    const rayCount = 32;
    for (let i = 0; i < rayCount; i++) {
      const a0 = (i / rayCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / (rayCount * 3.2);
      const rg = ctx.createRadialGradient(cx, cy, 110, cx, cy, cw * 0.72);
      rg.addColorStop(0, i % 2 === 0 ? "rgba(245,216,138,0.14)" : "rgba(245,216,138,0.06)");
      rg.addColorStop(1, "rgba(245,216,138,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, cw * 0.75, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Cadre fin art-déco aux coins arrondis
    const padX = 68, padTop = topY + 52, padW = cw - padX * 2, padH = botY - topY - 104;
    const frameGrad = ctx.createLinearGradient(padX, padTop, padX + padW, padTop + padH);
    frameGrad.addColorStop(0, "#f3d586");
    frameGrad.addColorStop(0.3, "#9c7834");
    frameGrad.addColorStop(0.55, "#fae7ae");
    frameGrad.addColorStop(0.8, "#8f6c2c");
    frameGrad.addColorStop(1, "#e8c46c");
    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 5;
    drawRoundedRect(ctx, padX, padTop, padW, padH, 34);
    ctx.stroke();

    ctx.strokeStyle = "rgba(243,213,134,0.32)";
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, padX + 16, padTop + 16, padW - 32, padH - 32, 24);
    ctx.stroke();

    // Emblème central sculpté
    ensureBoosterLogo();
    if (boosterLogoImg && boosterLogoImg.complete && boosterLogoImg.naturalWidth > 0) {
      // Fin cercle collector discret derrière le logo (sans l'écraser ni le rogner)
      ctx.save();
      ctx.strokeStyle = "rgba(240,206,120,0.26)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 250, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.strokeStyle = i % 3 === 0 ? "rgba(244,215,135,0.55)" : "rgba(240,206,120,0.28)";
        ctx.lineWidth = i % 3 === 0 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 244, cy + Math.sin(a) * 244);
        ctx.lineTo(cx + Math.cos(a) * 258, cy + Math.sin(a) * 258);
        ctx.stroke();
      }
      ctx.restore();

      ctx.drawImage(boosterLogoImg, cx - 290, cy - 290, 580, 580);
    } else {
      // Fallback instantané avant le décodage de /logo.webp : anneau extérieur + médaillon + étoile sculptée
      ctx.save();
      ctx.strokeStyle = "rgba(240,206,120,0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 224, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const r0 = i % 6 === 0 ? 210 : 217;
        const r1 = i % 6 === 0 ? 236 : 229;
        ctx.strokeStyle = i % 6 === 0 ? "#f4d787" : "rgba(240,206,120,0.45)";
        ctx.lineWidth = i % 6 === 0 ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
      ctx.restore();

      // Médaillon sombre + double anneau doré métallique
      const med = ctx.createRadialGradient(cx, cy - 30, 20, cx, cy, 192);
      med.addColorStop(0, "#2f2518");
      med.addColorStop(0.65, "#120f0c");
      med.addColorStop(1, "#08070a");
      ctx.fillStyle = med;
      ctx.beginPath();
      ctx.arc(cx, cy, 190, 0, Math.PI * 2);
      ctx.fill();

      const ringG = ctx.createLinearGradient(cx - 190, cy - 190, cx + 190, cy + 190);
      ringG.addColorStop(0, "#fff0bd");
      ringG.addColorStop(0.32, "#c89b42");
      ringG.addColorStop(0.55, "#fbe49e");
      ringG.addColorStop(0.82, "#8f6b28");
      ringG.addColorStop(1, "#f2cf78");
      ctx.strokeStyle = ringG;
      ctx.lineWidth = 14;
      ctx.stroke();

      ctx.strokeStyle = "rgba(250,231,174,0.45)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 162, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.fillStyle = "rgba(250,224,148,0.22)";
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      drawStar4(ctx, 0, 0, 108, 16);
      ctx.fill();
      ctx.restore();

      const starG = ctx.createLinearGradient(cx, cy - 130, cx, cy + 130);
      starG.addColorStop(0, "#fff9e2");
      starG.addColorStop(0.45, "#f3cf73");
      starG.addColorStop(1, "#b88934");
      ctx.fillStyle = starG;
      ctx.shadowColor = "rgba(255,224,140,0.45)";
      ctx.shadowBlur = 24;
      drawStar4(ctx, cx, cy, 132, 24);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Ligne décorative sous le sceau
    const divY = topY + (botY - topY) * 0.60;
    const divG = ctx.createLinearGradient(cx - 320, divY, cx + 320, divY);
    divG.addColorStop(0, "rgba(240,206,120,0)");
    divG.addColorStop(0.35, "rgba(240,206,120,0.65)");
    divG.addColorStop(0.5, "#fff2c6");
    divG.addColorStop(0.65, "rgba(240,206,120,0.65)");
    divG.addColorStop(1, "rgba(240,206,120,0)");
    ctx.strokeStyle = divG;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 320, divY);
    ctx.lineTo(cx + 320, divY);
    ctx.stroke();

    // Titre métallique façon logo de booster collector
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const titleY1 = topY + (botY - topY) * 0.675;
    const titleY2 = topY + (botY - topY) * 0.775;

    ctx.font = `700 56px ${SERIF}`;
    ctx.fillStyle = "#e8c87a";
    ctx.fillText("C  O  D  E", cx, titleY1);

    const omertaG = ctx.createLinearGradient(0, titleY2 - 64, 0, titleY2 + 64);
    omertaG.addColorStop(0, "#fff8df");
    omertaG.addColorStop(0.42, "#f3cf76");
    omertaG.addColorStop(0.72, "#c6963e");
    omertaG.addColorStop(1, "#f7de97");
    ctx.font = `900 132px ${SERIF}`;
    ctx.fillStyle = omertaG;
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillText("OMERTA", cx, titleY2);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Cartouche pill du bas (mention « BOOSTER · 5 CARTES »)
    const pillY = topY + (botY - topY) * 0.885;
    ctx.font = `700 34px ${SANS}`;
    const tw = Math.min(cw - 240, ctx.measureText(label).width + 88);
    const pillH = 66;
    drawRoundedRect(ctx, cx - tw / 2, pillY - pillH / 2, tw, pillH, pillH / 2);
    ctx.fillStyle = "rgba(12,10,14,0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(240,206,120,0.75)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#f4da93";
    ctx.fillText(label, cx, pillY + 2);
  } else {
    // Dos du paquet : motif géométrique discret + soudure verticale centrale façon booster Pokémon
    ctx.save();
    ctx.strokeStyle = "rgba(224,189,106,0.08)";
    ctx.lineWidth = 3;
    for (let i = -ch; i < cw + ch; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, topY);
      ctx.lineTo(i + (botY - topY), botY);
      ctx.stroke();
    }
    ctx.restore();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 30px ${SERIF}`;
    ctx.fillStyle = "rgba(224,189,106,0.34)";
    for (let y = topY + 120; y < botY - 80; y += 118) {
      ctx.fillText("CODE OMERTA   ✦   CODE OMERTA", cx, y);
    }

    // Ombre douce sous le rabat central
    const finShadow = ctx.createLinearGradient(cx - 72, 0, cx + 72, 0);
    finShadow.addColorStop(0, "rgba(0,0,0,0)");
    finShadow.addColorStop(0.22, "rgba(0,0,0,0.45)");
    finShadow.addColorStop(0.78, "rgba(0,0,0,0.45)");
    finShadow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = finShadow;
    ctx.fillRect(cx - 72, topY, 144, botY - topY);

    // Soudure centrale dorée satinée
    foilGold(ctx, cx - 44, topY, 88, botY - topY, false);
    ctx.strokeStyle = "rgba(255,246,214,0.38)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 43, topY);
    ctx.lineTo(cx - 43, botY);
    ctx.moveTo(cx + 43, topY);
    ctx.lineTo(cx + 43, botY);
    ctx.stroke();
  }

  // Sertissages dorés satinés en haut et en bas (style booster Pokémon)
  foilGold(ctx, 0, 0, cw, topY + 3, true);
  foilGold(ctx, 0, botY, cw, SEAL * k, true);

  // Ligne d'ouverture discrète + repère flèche à gauche (glisser gauche → droite)
  ctx.save();
  ctx.setLineDash([16, 12]);
  ctx.strokeStyle = "rgba(48,32,8,0.62)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, topY + 2);
  ctx.lineTo(cw, topY + 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (front) {
    // Petit repère visuel discret sur le bord gauche de la bande à déchirer
    ctx.fillStyle = "rgba(54,36,8,0.75)";
    ctx.beginPath();
    ctx.moveTo(34, topY - 26);
    ctx.lineTo(62, topY - 12);
    ctx.lineTo(34, topY + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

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

type PooledEngine = {
  attach: (nextHost: HTMLElement, nextOpts: Options) => BoosterScene;
  isContextLost: () => boolean;
  destroy: () => void;
};

let pooledEngine: PooledEngine | null = null;

function createPooledEngine(initialHost: HTMLElement, initialOpts: Options): PooledEngine {
  let currentHost = initialHost;
  let opts = initialOpts;
  let currentLabel = initialOpts.label;
  let activeToken = 0;
  let running = false;
  let stripDirty = false;
  let finishTimer: ReturnType<typeof setTimeout> | null = null;
  let dropTimer: ReturnType<typeof setTimeout> | null = null;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.domElement.style.touchAction = "none"; // glissé gauche→droite = ouverture, appui long = rotation 3D
  renderer.domElement.style.cursor = "grab";

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTex = pmrem.fromScene(room, 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.25, 9.6);
  camera.lookAt(0, 0.15, 0);

  const key = new THREE.DirectionalLight(0xfff3dc, 1.65);
  key.position.set(2.2, 3.2, 5.2);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xdbe8ff, 0.6);
  rim.position.set(-3.2, 1.5, -2.5);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xffdf9e, 0.35);
  fill.position.set(-1.8, -2.2, 3.5);
  scene.add(fill);

  const pack = new THREE.Group();
  scene.add(pack);

  let frontTex = packTexture(true, currentLabel);
  const backTex = packTexture(false);
  const roughTex = packRoughnessTexture();
  const normalTex = packNormalTexture();
  const foil = (map: THREE.Texture) =>
    new THREE.MeshPhysicalMaterial({
      map,
      roughnessMap: roughTex,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(0.22, 0.22),
      metalness: 0.42,
      roughness: 1,
      clearcoat: 0.32,
      clearcoatRoughness: 0.32,
      iridescence: 0.14,
      iridescenceIOR: 1.35,
      envMapIntensity: 1.0,
    });
  const frontMat = foil(frontTex);
  const backMat = foil(backTex);

  const NX = 140;
  const bodyFront = grid(NX, 110, YB, YT, (x, y) => bodyZ(x, y, false), { top: tearZig }, false);
  const bodyBack = grid(NX, 110, YB, YT, (x, y) => bodyZ(x, y, true), { top: tearZig }, true);
  pack.add(new THREE.Mesh(bodyFront, frontMat), new THREE.Mesh(bodyBack, backMat));

  // Intérieur sombre, visible par l'ouverture
  const innerMat = new THREE.MeshBasicMaterial({ color: 0x050403, side: THREE.DoubleSide });
  const inner = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 2 * SIDE - 0.1, YT - YB - SEAL - 0.1),
    innerMat,
  );
  inner.position.y = (YT - 0.05 + YB + SEAL) / 2;
  pack.add(inner);

  // Bande du haut (déformée à chaque image)
  const stripFront = grid(NX, 14, YT, H / 2, stripZ, { bottom: tearZig }, false);
  const stripBack = grid(NX, 14, YT, H / 2, stripZ, { bottom: tearZig }, true);
  const stripMatF = foil(frontTex);
  const stripMatB = foil(backTex);
  stripMatF.transparent = stripMatB.transparent = true;
  const stripMeshes = [new THREE.Mesh(stripFront, stripMatF), new THREE.Mesh(stripBack, stripMatB)];
  pack.add(...stripMeshes);
  const stripBase = [stripFront, stripBack].map((g) => (g.getAttribute("position").array as Float32Array).slice());

  onBoosterLogoLoaded = () => {
    const nextTex = packTexture(true, currentLabel);
    frontMat.map = nextTex;
    stripMatF.map = nextTex;
    frontMat.needsUpdate = true;
    stripMatF.needsUpdate = true;
    frontTex.dispose();
    frontTex = nextTex;
    if (!running) renderer.render(scene, camera);
  };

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
  let drop = 0;        // 0 → 1 : le paquet vide glisse vers le bas pendant que les cartes sortent
  let dropping = false;
  let finishResolve: (() => void) | null = null;
  let dropResolve: (() => void) | null = null;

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

  const clearPendingTimers = () => {
    clearHoldTimer();
    if (finishTimer !== null) {
      clearTimeout(finishTimer);
      finishTimer = null;
    }
    if (dropTimer !== null) {
      clearTimeout(dropTimer);
      dropTimer = null;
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
    opts.onCommit(done);
  }

  function applyStrip() {
    stripDirty = true;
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
    if (peelTarget > prev) opts.onScrub?.(peelTarget - prev);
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
    const w = currentHost.clientWidth, h = currentHost.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    const f = opts.frame?.();
    if (f && f.width && f.height) {
      // Le paquet garde la taille qu'il aurait dans le cadre ; le canvas plus grand laisse de la place autour
      const hr = currentHost.getBoundingClientRect();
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
  const frameRect = () => opts.frame?.() ?? el.getBoundingClientRect();
  const ro = new ResizeObserver(resize);

  // ---------- Boucle ----------
  const clock = new THREE.Clock();
  let raf = 0;
  const approach = (v: number, t: number, speed: number, dt: number) => v + (t - v) * Math.min(1, dt * speed);
  let lastFrame = "";
  const tick = () => {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    // Le cadre peut changer sans que le canvas change de taille (mise en page, police chargée…) : on suit
    if (opts.frame) {
      const f = opts.frame(), hr = currentHost.getBoundingClientRect();
      const sig = `${Math.round(f.width)}:${Math.round(f.height)}:${Math.round(hr.left - f.left)}:${Math.round(hr.top - f.top)}:${Math.round(hr.width)}:${Math.round(hr.height)}`;
      if (sig !== lastFrame) { lastFrame = sig; resize(); }
    }
    const t = clock.elapsedTime;

    const prevPeel = peel;
    peel = approach(peel, peelTarget, drag.mode === "tear" ? 18 : committed ? 4.2 : 7, dt);
    if (Math.abs(peel - peelTarget) < 0.002) peel = peelTarget;
    fly = approach(fly, flyTarget, 3.2, dt);
    // La lumière filtre déjà pendant qu'on déchire, puis éclate à l'ouverture et s'adoucit quand le paquet descend
    const targetL = dropping ? Math.max(0, 1 - drop * 1.45) : Math.max(lightTarget, peel * 0.55);
    light = approach(light, targetL, dropping ? 7 : 5, dt);
    if (peel !== prevPeel || peel > 0) applyStrip();

    if (finishResolve && fly > 0.84) {
      if (finishTimer !== null) { clearTimeout(finishTimer); finishTimer = null; }
      finishResolve();
      finishResolve = null;
    }

    if (dropping) {
      drop = Math.min(1, drop + dt / 0.68);
      const fade = 1 - smooth(0.45, 0.98, drop);
      frontMat.opacity = fade;
      backMat.opacity = fade;
      innerMat.opacity = fade;
      tPitch = 0.16 * (drop * drop * (3 - 2 * drop));
      if (drop >= 1 && dropResolve) {
        if (dropTimer !== null) { clearTimeout(dropTimer); dropTimer = null; }
        dropResolve();
        dropResolve = null;
      }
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
    const reduce = opts.reduce;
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
    if (dropping) {
      pack.position.y = -(drop * drop) * 2.9;
      pack.position.x = 0;
    } else {
      pack.position.y = reduce ? 0 : Math.sin(t * 1.3) * 0.06;
      if (committed && !reduce && fly < 0.05) pack.position.x = Math.sin(t * 60) * 0.012 * light;
    }
    key.position.x = 2 + Math.sin(t * 0.7) * 1.5;

    renderer.render(scene, camera);
  };

  const resetPackState = () => {
    clearPendingTimers();
    enabled = true;
    committed = false;
    peel = 0; peelTarget = 0;
    fly = 0; flyTarget = 0;
    light = 0; lightTarget = 0;
    yaw = 0; pitch = 0; tYaw = 0; tPitch = 0;
    drop = 0; dropping = false;
    finishResolve = null;
    dropResolve = null;
    drag.mode = "none";
    drag.id = -1;
    lastFrame = "";

    if (stripDirty) {
      [stripFront, stripBack].forEach((g, k) => {
        (g.getAttribute("position").array as Float32Array).set(stripBase[k]);
        g.getAttribute("position").needsUpdate = true;
        g.computeVertexNormals();
      });
      stripDirty = false;
    }
    stripMeshes.forEach((m) => {
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
    });
    stripMatF.opacity = 1;
    stripMatB.opacity = 1;

    if (frontMat.transparent || frontMat.opacity !== 1 || backMat.transparent || innerMat.transparent) {
      frontMat.transparent = backMat.transparent = innerMat.transparent = false;
      frontMat.opacity = backMat.opacity = innerMat.opacity = 1;
      frontMat.needsUpdate = backMat.needsUpdate = innerMat.needsUpdate = true;
    }

    pack.position.set(0, 0, 0);
    pack.rotation.set(0, 0, 0);
    (glow.material as THREE.SpriteMaterial).opacity = 0;
    (seam.material as THREE.MeshBasicMaterial).opacity = 0;
    (beam.material as THREE.MeshBasicMaterial).opacity = 0;
    for (const r of rays) r.mat.opacity = 0;
    innerLight.intensity = 0;
    el.style.cursor = "grab";
  };

  const hibernate = () => {
    clearPendingTimers();
    if (running) {
      cancelAnimationFrame(raf);
      running = false;
    }
    ro.disconnect();
    drag.mode = "none";
    drag.id = -1;
    el.remove();
  };

  return {
    attach(nextHost: HTMLElement, nextOpts: Options): BoosterScene {
      if (running) {
        cancelAnimationFrame(raf);
        running = false;
        ro.disconnect();
      }
      const token = ++activeToken;
      currentHost = nextHost;
      opts = nextOpts;
      if (nextOpts.label !== currentLabel) {
        const nextTex = packTexture(true, nextOpts.label);
        frontMat.map = nextTex;
        stripMatF.map = nextTex;
        frontMat.needsUpdate = true;
        stripMatF.needsUpdate = true;
        frontTex.dispose();
        frontTex = nextTex;
        currentLabel = nextOpts.label;
      }
      resetPackState();
      if (el.parentElement !== currentHost) currentHost.appendChild(el);
      ro.observe(currentHost);
      resize();
      clock.getDelta();
      running = true;
      tick();

      return {
        open: commit,
        setEnabled(on) {
          if (token !== activeToken) return;
          enabled = on;
          el.style.cursor = "grab";
        },
        finish() {
          peelTarget = 1;
          flyTarget = 1;
          lightTarget = 1;
          if (opts.reduce) { peel = 1; fly = 1; light = 1; }
          if (finishTimer !== null) { clearTimeout(finishTimer); finishTimer = null; }
          return new Promise((r) => {
            finishResolve = r;
            // Sécurité : si l'animation est mise en pause (onglet en arrière-plan, économie d'énergie), on termine quand même
            finishTimer = setTimeout(() => {
              finishTimer = null;
              if (finishResolve !== r) return;
              peel = peelTarget; fly = 1; light = 1;
              finishResolve = null;
              r();
            }, 1800);
          });
        },
        dropWrapper() {
          if (opts.reduce) {
            drop = 1;
            dropping = true;
            return Promise.resolve();
          }
          frontMat.transparent = backMat.transparent = innerMat.transparent = true;
          frontMat.needsUpdate = backMat.needsUpdate = innerMat.needsUpdate = true;
          dropping = true;
          if (dropTimer !== null) { clearTimeout(dropTimer); dropTimer = null; }
          return new Promise((r) => {
            dropResolve = r;
            dropTimer = setTimeout(() => {
              dropTimer = null;
              if (dropResolve !== r) return;
              drop = 1;
              dropResolve = null;
              r();
            }, 1100);
          });
        },
        reseal() {
          if (token !== activeToken) return;
          committed = false;
          peelTarget = 0;
          flyTarget = 0;
          lightTarget = 0;
        },
        dispose() {
          if (token !== activeToken) return;
          hibernate();
        },
      };
    },
    isContextLost: () => Boolean(renderer.getContext()?.isContextLost?.()),
    destroy() {
      onBoosterLogoLoaded = null;
      hibernate();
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
      [frontTex, backTex, roughTex, normalTex, glowTex, seamTex, columnTex, rayTex, envTex].forEach((t) => t.dispose());
      unitUpGeo.dispose();
      rays.forEach((r) => r.mat.dispose());
      room.dispose?.();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}

/** Crée ou réveille la scène 3D du booster (hibernée entre navigations pour un retour instantané). */
export function createBoosterScene(host: HTMLElement, options: Options): BoosterScene {
  if (pooledEngine && pooledEngine.isContextLost()) {
    pooledEngine.destroy();
    pooledEngine = null;
  }
  if (!pooledEngine) {
    pooledEngine = createPooledEngine(host, options);
  }
  return pooledEngine.attach(host, options);
}
