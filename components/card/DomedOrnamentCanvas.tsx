"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Rarity } from "@/lib/types";
import { useCardTilt } from "./CardTiltContext";

const VERTEX_SHADER = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vec2 uv = aPos * 0.5 + 0.5;
    uv.y = 1.0 - uv.y;
    vUv = uv;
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
  uniform vec3 uTint;
  uniform float uDomeStrength;
  uniform float uIridescent;
  uniform float uColorMode;

  float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  // Champ de hauteur bombé : combine épaisseur d'alpha (2px + 5px) et relief lumineux local
  float domeHeight(vec2 uv) {
    vec4 s = texture2D(uTex, uv);
    float core = s.a;
    vec2 d2 = uTexelSize * 2.0;
    vec2 d5 = uTexelSize * 5.0;
    float avg2 = (
      texture2D(uTex, uv + vec2(-d2.x, 0.0)).a +
      texture2D(uTex, uv + vec2( d2.x, 0.0)).a +
      texture2D(uTex, uv + vec2(0.0, -d2.y)).a +
      texture2D(uTex, uv + vec2(0.0,  d2.y)).a
    ) * 0.25;
    float avg5 = (
      texture2D(uTex, uv + vec2(-d5.x, -d5.y)).a +
      texture2D(uTex, uv + vec2( d5.x, -d5.y)).a +
      texture2D(uTex, uv + vec2(-d5.x,  d5.y)).a +
      texture2D(uTex, uv + vec2( d5.x,  d5.y)).a
    ) * 0.25;
    float pillow = pow(clamp(core * 0.5 + avg2 * 0.3 + avg5 * 0.2, 0.0, 1.0), 0.72);
    return pillow * (0.65 + 0.35 * luma(s.rgb));
  }

  void main() {
    vec4 base = texture2D(uTex, vUv);
    if (base.a < 0.01) discard;

    vec2 stepUv = uTexelSize * 2.0;
    float hl = domeHeight(vUv - vec2(stepUv.x, 0.0));
    float hr = domeHeight(vUv + vec2(stepUv.x, 0.0));
    float ht = domeHeight(vUv - vec2(0.0, stepUv.y));
    float hb = domeHeight(vUv + vec2(0.0, stepUv.y));

    float gx = hr - hl;
    float gy = hb - ht;
    vec3 N = normalize(vec3(-gx * uDomeStrength, -gy * uDomeStrength, 1.0));

    vec2 tiltOffset = (uTilt - 0.5) * 2.0;
    float drift = sin(uTime * 1.1) * 0.1;
    vec3 L = normalize(vec3(tiltOffset.x * 1.35 + drift, -tiltOffset.y * 1.2 - 0.22, 1.05));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);

    // Ombrage courbe (N.L) pour le volume arrondi + reflet spéculaire métallique
    float ndotl = clamp(dot(N, L), 0.0, 1.0);
    float curvedShade = 0.72 + ndotl * 0.46;
    float spec = pow(max(dot(N, H), 0.0), 26.0);

    vec3 specColor = uTint;
    if (uIridescent > 0.5) {
      float shift = dot(N.xy, tiltOffset) * 2.2 + (vUv.x + vUv.y) * 1.6;
      vec3 cyan = vec3(0.55, 0.92, 1.0);
      vec3 magenta = vec3(0.95, 0.58, 1.0);
      specColor = mix(cyan, magenta, 0.5 + 0.5 * sin(shift * 3.14159));
    }

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
    vec3 baseColor = base.rgb;
    float wave = 0.0;
    vec3 flashTint = vec3(0.0);
    float broadSpec = pow(max(dot(N, H), 0.0), 12.0);
    float specBoost = 0.95;
    float broadBoost = 0.0;
    float fresnelBoost = 0.14;
    float flashAmount = 0.0;

    if (uColorMode > 0.5) {
      float lum = clamp(luma(base.rgb), 0.0, 1.0);
      float diag = vUv.x * 1.15 + vUv.y * 0.85;
      float sweepCoord = diag - tiltOffset.x * 0.95 - tiltOffset.y * 0.65 + sin(uTime * 1.1) * 0.04;
      float glint1 = exp(-pow((fract(sweepCoord * 1.35) - 0.5) * 4.2, 2.0));
      float glint2 = exp(-pow((fract(sweepCoord * 1.35 + 0.5) - 0.5) * 5.0, 2.0)) * 0.55;
      wave = clamp(glint1 + glint2, 0.0, 1.0);

      if (uColorMode < 1.5) {
        // Or métallique (Épique holo)
        float t = clamp((lum - 0.14) / 0.58, 0.0, 1.0);
        float metalT = clamp(t * 0.55 + wave * 0.45, 0.0, 1.0);
        vec3 bronze = vec3(0.58, 0.30, 0.04);
        vec3 amberGold = vec3(0.92, 0.62, 0.12);
        vec3 brightGold = vec3(1.0, 0.85, 0.32);
        vec3 champagne = vec3(1.0, 0.97, 0.78);
        baseColor = mix(bronze, amberGold, smoothstep(0.0, 0.42, metalT));
        baseColor = mix(baseColor, brightGold, smoothstep(0.38, 0.78, metalT));
        baseColor = mix(baseColor, champagne, smoothstep(0.74, 1.0, metalT));
        flashTint = champagne;
        specBoost = 1.15;
        broadBoost = 0.48;
        fresnelBoost = 0.28;
        flashAmount = 0.42;
      } else if (uColorMode < 2.5) {
        // Bleu Diamant LoL (Légendaire holo)
        float t = clamp((lum - 0.18) / 0.66, 0.0, 1.0);
        float dSweep = diag - tiltOffset.x * 0.45 - tiltOffset.y * 0.35 + sin(uTime * 0.9) * 0.03;
        float dg1 = exp(-pow((fract(dSweep * 1.35) - 0.5) * 4.2, 2.0));
        float dg2 = exp(-pow((fract(dSweep * 1.35 + 0.5) - 0.5) * 5.0, 2.0)) * 0.55;
        wave = clamp(dg1 + dg2, 0.0, 1.0);

        float metalT = clamp(t * 0.70 + wave * 0.30, 0.0, 1.0);
        vec3 deepDiamond = vec3(0.24, 0.48, 0.86);
        vec3 coreDiamond = vec3(0.38, 0.72, 1.0);
        vec3 icyDiamond = vec3(0.64, 0.90, 1.0);
        vec3 diamondWhite = vec3(0.93, 0.99, 1.0);
        baseColor = mix(deepDiamond, coreDiamond, smoothstep(0.0, 0.42, metalT));
        baseColor = mix(baseColor, icyDiamond, smoothstep(0.38, 0.78, metalT));
        baseColor = mix(baseColor, diamondWhite, smoothstep(0.74, 1.0, metalT));
        flashTint = diamondWhite;
        specBoost = 1.05;
        broadBoost = 0.32;
        fresnelBoost = 0.22;
        flashAmount = 0.26;
      } else {
        // Or sculpté calibré pour les ornements argentés clairs de Prismatique holo
        float t = clamp((lum - 0.45) / 0.52, 0.0, 1.0);
        float pSweep = diag - tiltOffset.x * 0.55 - tiltOffset.y * 0.40 + sin(uTime * 0.9) * 0.03;
        float pg1 = exp(-pow((fract(pSweep * 1.35) - 0.5) * 4.2, 2.0));
        float pg2 = exp(-pow((fract(pSweep * 1.35 + 0.5) - 0.5) * 5.0, 2.0)) * 0.55;
        wave = clamp(pg1 + pg2, 0.0, 1.0);

        float metalT = clamp(t * 0.72 + wave * 0.28, 0.0, 1.0);
        vec3 bronze = vec3(0.36, 0.18, 0.02);
        vec3 amberGold = vec3(0.76, 0.48, 0.06);
        vec3 brightGold = vec3(0.94, 0.69, 0.16);
        vec3 warmGoldHi = vec3(1.0, 0.86, 0.42);
        baseColor = mix(bronze, amberGold, smoothstep(0.0, 0.40, metalT));
        baseColor = mix(baseColor, brightGold, smoothstep(0.38, 0.76, metalT));
        baseColor = mix(baseColor, warmGoldHi, smoothstep(0.74, 1.0, metalT));
        flashTint = warmGoldHi;
        specBoost = 0.65;
        broadBoost = 0.18;
        fresnelBoost = 0.12;
        flashAmount = 0.14;
      }
    }

    vec3 lit = baseColor * curvedShade + specColor * (spec * specBoost + broadSpec * broadBoost + fresnel * fresnelBoost) + flashTint * (wave * flashAmount);
    gl_FragColor = vec4(clamp(lit, 0.0, 1.0), base.a);
  }
`;

const RARITY_SHADER_CONFIG: Partial<Record<Rarity, { tint: [number, number, number]; strength: number; iridescent: number }>> = {
  epique: { tint: [0.92, 0.80, 1.0], strength: 4.2, iridescent: 0 },
  legendaire: { tint: [1.0, 0.93, 0.62], strength: 4.8, iridescent: 0 },
  prismatique: { tint: [0.92, 0.97, 1.0], strength: 5.4, iridescent: 0 },
  unique: { tint: [0.68, 0.95, 1.0], strength: 5.6, iridescent: 0 },
};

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

const DIAMOND_SHADER_CONFIG = { tint: [0.78, 0.95, 1.0] as [number, number, number], strength: 5.0, iridescent: 0 };
const PRISM_GOLD_SHADER_CONFIG = { tint: [1.0, 0.88, 0.48] as [number, number, number], strength: 5.0, iridescent: 0 };

/**
 * Rendu WebGL1 des motifs en relief bombé : calcule un dôme lissé à partir de l'alpha
 * et éclaire les courbes métalliques en temps réel selon le tilt 3D.
 */
export default function DomedOrnamentCanvas({
  src,
  rarity,
  colorOverride,
  className = "",
  style,
}: {
  src: string;
  rarity: Rarity;
  colorOverride?: "gold" | "diamond" | "prism-gold";
  className?: string;
  style?: CSSProperties;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tiltRef = useCardTilt();
  const [webglReady, setWebglReady] = useState(false);

  const cfg =
    (colorOverride === "gold"
      ? RARITY_SHADER_CONFIG.legendaire
      : colorOverride === "diamond"
        ? DIAMOND_SHADER_CONFIG
        : colorOverride === "prism-gold"
          ? PRISM_GOLD_SHADER_CONFIG
          : RARITY_SHADER_CONFIG[rarity]) ?? {
      tint: [1, 1, 1],
      strength: 4.2,
      iridescent: 0,
    };
  const colorMode = colorOverride === "gold" ? 1 : colorOverride === "diamond" ? 2 : colorOverride === "prism-gold" ? 3 : 0;
  const configRef = useRef({
    tr: cfg.tint[0],
    tg: cfg.tint[1],
    tb: cfg.tint[2],
    domeStrength: cfg.strength,
    iridescent: cfg.iridescent,
    colorMode,
  });
  configRef.current = {
    tr: cfg.tint[0],
    tg: cfg.tint[1],
    tb: cfg.tint[2],
    domeStrength: cfg.strength,
    iridescent: cfg.iridescent,
    colorMode,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let raf = 0;
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false, powerPreference: "high-performance" });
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
    const uTex = gl.getUniformLocation(prog, "uTex");
    const uTexelSize = gl.getUniformLocation(prog, "uTexelSize");
    const uTilt = gl.getUniformLocation(prog, "uTilt");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uTint = gl.getUniformLocation(prog, "uTint");
    const uDomeStrength = gl.getUniformLocation(prog, "uDomeStrength");
    const uIridescent = gl.getUniformLocation(prog, "uIridescent");
    const uColorMode = gl.getUniformLocation(prog, "uColorMode");

    const tex = gl.createTexture();
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      if (cancelled) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      } catch {
        return;
      }

      setWebglReady(true);
      const start = performance.now();

      const render = (now: number) => {
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(canvas.clientWidth * dpr);
        const h = Math.round(canvas.clientHeight * dpr);
        if (w > 0 && h > 0) {
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          gl.viewport(0, 0, w, h);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.useProgram(prog);
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.enableVertexAttribArray(aPos);
          gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(uTex, 0);
          gl.uniform2f(uTexelSize, 1 / Math.max(1, img.naturalWidth), 1 / Math.max(1, img.naturalHeight));
          gl.uniform2f(uTilt, tiltRef.current.x, tiltRef.current.y);
          gl.uniform1f(uTime, (now - start) * 0.001);
          const c = configRef.current;
          gl.uniform3f(uTint, c.tr, c.tg, c.tb);
          gl.uniform1f(uDomeStrength, c.domeStrength);
          gl.uniform1f(uIridescent, c.iridescent);
          gl.uniform1f(uColorMode, c.colorMode);

          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        raf = requestAnimationFrame(render);
      };

      raf = requestAnimationFrame(render);
    };

    img.onerror = () => {
      if (!cancelled) setWebglReady(false);
    };
    img.src = src;

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [src, tiltRef]);

  const fallbackFilter =
    colorOverride === "gold"
      ? "sepia(1) saturate(3.5) hue-rotate(-2deg) brightness(1.04) contrast(1.08)"
      : colorOverride === "prism-gold"
        ? "sepia(1) saturate(4.0) hue-rotate(-5deg) brightness(0.92) contrast(1.12)"
        : colorOverride === "diamond"
          ? "hue-rotate(168deg) saturate(1.75) brightness(1.22) contrast(1.06)"
          : undefined;

  return (
    <div className={className} style={style} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- fallback si WebGL indisponible */}
      <img
        src={src}
        alt=""
        draggable={false}
        style={fallbackFilter ? { filter: fallbackFilter } : undefined}
        className={`h-full w-full select-none transition-opacity duration-200 ${webglReady ? "opacity-0" : "opacity-100"}`}
      />
      <canvas
        ref={canvasRef}
        className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 ${webglReady ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
