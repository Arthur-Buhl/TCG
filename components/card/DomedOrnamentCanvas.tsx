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
    vec3 lit = base.rgb * curvedShade + specColor * (spec * 0.95 + fresnel * 0.14);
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

/**
 * Rendu WebGL1 des motifs en relief bombé : calcule un dôme lissé à partir de l'alpha
 * et éclaire les courbes métalliques en temps réel selon le tilt 3D.
 */
export default function DomedOrnamentCanvas({
  src,
  rarity,
  className = "",
  style,
}: {
  src: string;
  rarity: Rarity;
  className?: string;
  style?: CSSProperties;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tiltRef = useCardTilt();
  const [webglReady, setWebglReady] = useState(false);

  const cfg = RARITY_SHADER_CONFIG[rarity] ?? { tint: [1, 1, 1], strength: 4.2, iridescent: 0 };
  const [tr, tg, tb] = cfg.tint;
  const domeStrength = cfg.strength;
  const iridescent = cfg.iridescent;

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
          gl.uniform3f(uTint, tr, tg, tb);
          gl.uniform1f(uDomeStrength, domeStrength);
          gl.uniform1f(uIridescent, iridescent);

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
  }, [src, tiltRef, tr, tg, tb, domeStrength, iridescent]);

  return (
    <div className={className} style={style} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- fallback si WebGL indisponible */}
      <img
        src={src}
        alt=""
        draggable={false}
        className={`h-full w-full select-none transition-opacity duration-200 ${webglReady ? "opacity-0" : "opacity-100"}`}
      />
      <canvas
        ref={canvasRef}
        className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 ${webglReady ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
