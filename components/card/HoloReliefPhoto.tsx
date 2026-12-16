"use client";

import { useEffect, useRef, useState } from "react";
import type { Rarity } from "@/lib/types";
import { useCardTilt } from "./CardTiltContext";
import { SECRET_GLITCH_PERIOD_MS } from "./SecretGlitchSync";

type RarityTint = {
  primary: [number, number, number];
  secondary: [number, number, number];
  prismatic: number;
};

const RARITY_TINTS: Record<Rarity, RarityTint> = {
  commun: { primary: [0.98, 0.88, 0.58], secondary: [1.0, 0.96, 0.82], prismatic: 0 },
  rare: { primary: [0.98, 0.88, 0.58], secondary: [1.0, 0.96, 0.82], prismatic: 0 },
  epique: { primary: [0.85, 0.68, 1.0], secondary: [0.96, 0.91, 1.0], prismatic: 0 },
  legendaire: { primary: [1.0, 0.9, 0.56], secondary: [1.0, 0.97, 0.84], prismatic: 0 },
  prismatique: { primary: [0.52, 0.88, 1.0], secondary: [0.94, 0.68, 1.0], prismatic: 1 },
  unique: { primary: [0.42, 0.94, 1.0], secondary: [0.94, 0.98, 1.0], prismatic: 0 },
};

const VERTEX_SHADER = `
  attribute vec2 aPos;
  varying vec2 vUv;
  uniform vec2 uScale;
  void main() {
    vec2 uv = aPos * 0.5 + 0.5;
    uv.y = 1.0 - uv.y;
    // Reproduction exacte de object-fit: cover
    vUv = (uv - 0.5) * uScale + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform vec2 uTexelSize;
  uniform vec2 uTilt;
  uniform float uTime;
  uniform vec3 uPrimaryTint;
  uniform vec3 uSecondaryTint;
  uniform float uPrismatic;
  uniform float uGlitch;
  uniform float uGlitchPhase;

  float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  vec2 sobelGrad(vec2 uv, vec2 stepSize) {
    float tl = luma(texture2D(uTex, uv + vec2(-stepSize.x, -stepSize.y)).rgb);
    float tc = luma(texture2D(uTex, uv + vec2( 0.0,         -stepSize.y)).rgb);
    float tr = luma(texture2D(uTex, uv + vec2( stepSize.x, -stepSize.y)).rgb);
    float ml = luma(texture2D(uTex, uv + vec2(-stepSize.x,  0.0)).rgb);
    float mr = luma(texture2D(uTex, uv + vec2( stepSize.x,  0.0)).rgb);
    float bl = luma(texture2D(uTex, uv + vec2(-stepSize.x,  stepSize.y)).rgb);
    float bc = luma(texture2D(uTex, uv + vec2( 0.0,          stepSize.y)).rgb);
    float br = luma(texture2D(uTex, uv + vec2( stepSize.x,  stepSize.y)).rgb);
    float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
    float gy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
    return vec2(gx, gy);
  }

  void main() {
    float dx = 0.0;
    float chroma = 0.0;
    float scanFlash = 0.0;

    if (uGlitch > 0.5) {
      float p = fract(uGlitchPhase);

      // Pulse 1 : léger split chromatique synchro avec le 1er sursaut du cadre
      if (p >= 0.28 && p <= 0.36) {
        chroma = 0.0065 * sin((p - 0.28) / 0.08 * 3.14159);
      }

      // Grosse déchirure principale (70%-80%) alignée sur les tranches horizontales du cadre
      if (p >= 0.70 && p <= 0.80) {
        // Bande médiane-basse (alignée sur carte Y 54%..74% = photo vUv.y 0.48..0.79)
        if (vUv.y >= 0.48 && vUv.y <= 0.79) {
          if (p >= 0.71 && p < 0.75) dx = -0.052;
          else if (p >= 0.75 && p < 0.78) dx = 0.040;
          else if (p >= 0.78) dx = -0.022;
        }
        // Bande inférieure (alignée sur tranche basse du cadre)
        else if (vUv.y >= 0.94) {
          if (p >= 0.72 && p < 0.76) dx = 0.044;
          else if (p >= 0.76) dx = -0.028;
        }
        // Fine micro-bande supérieure
        else if (vUv.y >= 0.06 && vUv.y <= 0.14) {
          if (p >= 0.72 && p < 0.755) dx = 0.026;
        }

        chroma = 0.011 + abs(dx) * 0.35;
        scanFlash = sin(vUv.y * 220.0 + p * 60.0) * 0.045;
      }
    }

    vec2 gUv = clamp(vUv + vec2(dx, 0.0), 0.001, 0.999);
    vec4 base = texture2D(uTex, gUv);
    if (chroma > 0.0001) {
      float r = texture2D(uTex, clamp(gUv + vec2(chroma, 0.0), 0.001, 0.999)).r;
      float b = texture2D(uTex, clamp(gUv - vec2(chroma, 0.0), 0.001, 0.999)).b;
      base.rgb = vec3(r, base.g, b);
    }
    float baseLuma = luma(base.rgb);

    // Multi-scale Sobel emboss : biseau 3D physique net de 2-3px sur les vrais contours
    vec2 g1 = sobelGrad(gUv, uTexelSize * 1.5);
    vec2 g2 = sobelGrad(gUv, uTexelSize * 3.5);
    float gx = g1.x * 0.55 + g2.x * 1.15;
    float gy = g1.y * 0.55 + g2.y * 1.15;
    float edge = length(vec2(gx, gy));

    // Grain métal brossé anisotrope type Displate Limited Edition
    float brushFine = sin(vUv.y * 460.0 + vUv.x * 24.0) * 0.14;
    float brushMicro = sin(vUv.y * 920.0 - vUv.x * 40.0) * 0.06;
    float brushGrain = brushFine + brushMicro;

    vec3 N = normalize(vec3(-gx * 3.4, -gy * 3.4 + brushGrain, 0.72));

    // Direction lumineuse pilotée par le tilt (+ léger drift au repos)
    vec2 tiltOffset = (uTilt - 0.5) * 2.0;
    float tiltMag = clamp(length(tiltOffset), 0.0, 1.0);
    float drift = sin(uTime * 0.9) * 0.08;
    vec3 L = normalize(vec3(tiltOffset.x * 1.45 + drift, -tiltOffset.y * 1.25 - 0.22, 0.95));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);

    float ndotl = dot(N, L);
    float ndoth = max(dot(N, H), 0.0);
    float reliefWeight = smoothstep(0.03, 0.32, edge);

    // Ombre + lumière tactile sur chaque arête embossée
    float embossShade = mix(0.84, 1.18, clamp(ndotl * 0.5 + 0.5, 0.0, 1.0));
    vec3 sculptedBase = mix(base.rgb, base.rgb * embossShade, clamp(reliefWeight * 0.85 + 0.18, 0.0, 1.0));
    // Modulation discrète du grain brossé métallique sur la plaque
    sculptedBase *= 1.0 + brushGrain * (0.12 + tiltMag * 0.22);

    // Vernis sélectif 3D brillant (arêtes + zones claires du sujet)
    float spec = pow(ndoth, 16.0);
    float varnishMask = clamp(reliefWeight * 1.1 + smoothstep(0.45, 0.92, baseLuma) * 0.45, 0.0, 1.0);

    // Bande de lumière métallique diagonale qui s'intensifie quand on incline sur le côté
    float sweepPos = gUv.x * 0.82 + gUv.y * 0.36 - tiltOffset.x * 0.75 + tiltOffset.y * 0.25;
    float sheen = exp(-pow((sweepPos - 0.52) * 3.8, 2.0)) * (0.12 + tiltMag * 0.21);

    vec3 primaryTint = uPrimaryTint;
    vec3 secondaryTint = uSecondaryTint;
    if (uPrismatic > 0.5) {
      float nacre = 0.5 + 0.5 * sin(sweepPos * 6.2831 + uTilt.x * 2.5);
      primaryTint = mix(uPrimaryTint, uSecondaryTint, nacre);
      secondaryTint = mix(uSecondaryTint, uPrimaryTint, nacre);
    }

    vec3 highlight =
      primaryTint * (spec * (0.22 + varnishMask * 0.68)) +
      secondaryTint * (sheen * (0.34 + reliefWeight * 0.5)) +
      vec3(0.25, 0.88, 1.0) * max(scanFlash, 0.0);

    vec3 outColor = clamp(sculptedBase + highlight, 0.0, 1.0);
    gl_FragColor = vec4(outColor, 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/**
 * Photo avec micro-relief métallique type Displate Limited Edition en WebGL1.
 * Charge l'image via fetch CORS (cache: "no-store") pour éviter le blocage
 * du cache disque non-CORS quand la photo a déjà été affichée dans la grille.
 */
export default function HoloReliefPhoto({ src, alt, rarity }: { src: string; alt: string; rarity: Rarity }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tiltRef = useCardTilt();
  const tintRef = useRef<RarityTint>(RARITY_TINTS[rarity]);
  tintRef.current = RARITY_TINTS[rarity];
  const rarityRef = useRef<Rarity>(rarity);
  rarityRef.current = rarity;
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let raf = 0;
    let objectUrl: string | null = null;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, "aPos");
    const uScale = gl.getUniformLocation(prog, "uScale");
    const uTex = gl.getUniformLocation(prog, "uTex");
    const uTexelSize = gl.getUniformLocation(prog, "uTexelSize");
    const uTilt = gl.getUniformLocation(prog, "uTilt");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uPrimaryTint = gl.getUniformLocation(prog, "uPrimaryTint");
    const uSecondaryTint = gl.getUniformLocation(prog, "uSecondaryTint");
    const uPrismatic = gl.getUniformLocation(prog, "uPrismatic");
    const uGlitch = gl.getUniformLocation(prog, "uGlitch");
    const uGlitchPhase = gl.getUniformLocation(prog, "uGlitchPhase");
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const tex = gl.createTexture();
    const img = new Image();

    const revokeObjectUrl = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
    };

    img.onload = () => {
      if (cancelled) {
        revokeObjectUrl();
        return;
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      } catch {
        revokeObjectUrl();
        return; // CORS bloqué : on garde l'<img> de base
      }
      revokeObjectUrl();

      setWebglReady(true);
      const start = performance.now();

      const render = (now: number) => {
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }

        const canvasRatio = w / h;
        const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
        const scaleX = imgRatio > canvasRatio ? canvasRatio / imgRatio : 1;
        const scaleY = imgRatio > canvasRatio ? 1 : imgRatio / canvasRatio;

        gl.viewport(0, 0, w, h);
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(uTex, 0);
        gl.uniform2f(uScale, scaleX, scaleY);
        gl.uniform2f(uTexelSize, 1 / Math.max(1, img.naturalWidth), 1 / Math.max(1, img.naturalHeight));
        gl.uniform2f(uTilt, tiltRef.current.x, tiltRef.current.y);
        gl.uniform1f(uTime, (now - start) * 0.001);
        const tint = tintRef.current;
        gl.uniform3f(uPrimaryTint, tint.primary[0], tint.primary[1], tint.primary[2]);
        gl.uniform3f(uSecondaryTint, tint.secondary[0], tint.secondary[1], tint.secondary[2]);
        gl.uniform1f(uPrismatic, tint.prismatic);
        const isSecret = rarityRef.current === "unique";
        gl.uniform1f(uGlitch, isSecret && !reduceMotion ? 1 : 0);
        gl.uniform1f(uGlitchPhase, isSecret && !reduceMotion ? (now % SECRET_GLITCH_PERIOD_MS) / SECRET_GLITCH_PERIOD_MS : 0);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        raf = requestAnimationFrame(render);
      };

      raf = requestAnimationFrame(render);
    };

    img.onerror = () => {
      revokeObjectUrl();
      if (!cancelled) setWebglReady(false);
    };

    (async () => {
      try {
        const res = await fetch(src, { mode: "cors", cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        img.src = objectUrl;
      } catch {
        if (cancelled) return;
        img.crossOrigin = "anonymous";
        img.src = src;
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      revokeObjectUrl();
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [src, tiltRef]);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- image de base + fallback si WebGL indisponible */}
      <img src={src} alt={alt} className="h-full w-full object-cover" />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 ${
          webglReady ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}
