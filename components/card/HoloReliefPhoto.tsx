"use client";

import { useEffect, useRef, useState } from "react";
import type { Rarity } from "@/lib/types";
import { useCardTilt } from "./CardTiltContext";

type RarityTint = {
  primary: [number, number, number];
  secondary: [number, number, number];
  prismatic: number;
};

const RARITY_TINTS: Record<Rarity, RarityTint> = {
  commun: { primary: [1.0, 0.84, 0.42], secondary: [1.0, 0.95, 0.78], prismatic: 0.35 },
  rare: { primary: [1.0, 0.84, 0.42], secondary: [1.0, 0.95, 0.78], prismatic: 0.35 },
  epique: { primary: [0.84, 0.62, 1.0], secondary: [1.0, 0.86, 0.45], prismatic: 0.45 },
  legendaire: { primary: [0.48, 0.82, 1.0], secondary: [1.0, 0.88, 0.48], prismatic: 0.55 },
  prismatique: { primary: [0.45, 0.88, 1.0], secondary: [0.96, 0.56, 1.0], prismatic: 1.0 },
  unique: { primary: [1.0, 0.9, 0.54], secondary: [0.85, 0.96, 1.0], prismatic: 0.7 },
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
    vec4 base = texture2D(uTex, vUv);

    // 3-scale Sobel emboss : biseau 3D physique net sur les contours du sujet
    vec2 g1 = sobelGrad(vUv, uTexelSize * 1.2);
    vec2 g2 = sobelGrad(vUv, uTexelSize * 2.8);
    vec2 g3 = sobelGrad(vUv, uTexelSize * 5.0);
    float gx = g1.x * 0.45 + g2.x * 0.85 + g3.x * 0.95;
    float gy = g1.y * 0.45 + g2.y * 0.85 + g3.y * 0.95;
    float edge = length(vec2(gx, gy));
    float reliefWeight = smoothstep(0.025, 0.25, edge);

    // Texture métal brossé anisotrope + micro-gravure diagonale holo (sans aliasing)
    float brush = sin(vUv.y * 190.0 + vUv.x * 16.0) * 0.6 + sin(vUv.y * 340.0 - vUv.x * 28.0) * 0.4;
    float foilGrid = sin((vUv.x + vUv.y) * 210.0) * sin((vUv.x - vUv.y) * 210.0);
    float microPerturb = brush * 0.16 + foilGrid * 0.12;

    vec3 N = normalize(vec3(-gx * 5.2 + foilGrid * 0.10, -gy * 5.2 + microPerturb, 0.55));

    // Direction lumineuse pilotée par le tilt (+ léger drift au repos)
    vec2 tiltOffset = (uTilt - 0.5) * 2.0;
    float tiltMag = clamp(length(tiltOffset), 0.0, 1.0);
    float activity = 0.32 + tiltMag * 0.68;
    float drift = sin(uTime * 0.9) * 0.06;
    vec3 L = normalize(vec3(tiltOffset.x * 1.45 + drift, -tiltOffset.y * 1.25 - 0.22, 0.95));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);

    float ndotl = dot(N, L);
    float ndoth = max(dot(N, H), 0.0);

    // Ombre + lumière tactile embossée sur les contours 3D
    float embossShade = mix(0.62, 1.30, clamp(ndotl * 0.5 + 0.5, 0.0, 1.0));
    vec3 sculptedBase = mix(base.rgb, base.rgb * embossShade, clamp(reliefWeight * 0.88 + 0.14, 0.0, 1.0));
    sculptedBase *= 1.0 + (brush * 0.07 + foilGrid * 0.05) * (0.35 + tiltMag * 0.85);

    // Onde lumineuse métallique / holographique qui traverse la photo au tilt
    float sweepCoord = vUv.x * 0.85 + vUv.y * 0.45 - tiltOffset.x * 1.15 - tiltOffset.y * 0.55 + sin(uTime * 0.9) * 0.05;
    float bandWide = exp(-pow((sweepCoord - 0.62) * 3.0, 2.0));
    float bandSharp = exp(-pow((sweepCoord - 0.62) * 8.5, 2.0));
    float bandSub = exp(-pow((sweepCoord - 0.18) * 5.2, 2.0)) * 0.55;
    float sweepIntensity = clamp(bandWide * 0.65 + bandSharp * 0.75 + bandSub, 0.0, 1.0);

    // Spectre irisé cosinus combiné aux teintes de la rareté
    vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (sweepCoord * 1.35 + tiltOffset.x * 0.55 + vUv.y * 0.35 + vec3(0.0, 0.33, 0.67)));
    float nacreMix = 0.5 + 0.5 * sin(sweepCoord * 6.28318 + tiltOffset.x * 2.2);
    vec3 rarityFoil = mix(uPrimaryTint, uSecondaryTint, nacreMix);
    vec3 foilColor = mix(rarityFoil, rainbow, uPrismatic * 0.82);

    // Texture tactile modulée dans le reflet (reste visible même sur les zones claires/blanches)
    float texMod = clamp(0.5 + 0.5 * (brush * 0.55 + foilGrid * 0.65), 0.0, 1.0);
    float foilStrength = clamp((sweepIntensity * (0.28 + texMod * 0.36) + reliefWeight * 0.14) * activity, 0.0, 0.78);
    vec3 metallicPhoto = mix(
      sculptedBase,
      sculptedBase * (0.76 + 0.46 * foilColor) + foilColor * (0.24 + 0.16 * texMod),
      foilStrength
    );

    // Reflet spéculaire net sur les arêtes 3D embossées
    float edgeSpec = pow(ndoth, 18.0);
    vec3 glint = mix(uSecondaryTint, foilColor, 0.5) * (edgeSpec * (0.22 + reliefWeight * 0.72) * activity);

    vec3 outColor = clamp(metallicPhoto + glint, 0.0, 1.0);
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
      {!webglReady && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mix-blend-overlay opacity-60"
          style={{
            background:
              "radial-gradient(circle at var(--mx, 50%) var(--my, 50%), rgba(255,255,255,0.65), transparent 55%), linear-gradient(var(--holo-angle, 125deg), transparent 22%, rgba(255,255,255,0.45) 48%, rgba(255,220,130,0.35) 54%, transparent 78%)",
          }}
        />
      )}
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
