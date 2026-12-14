"use client";

import { useEffect, useRef, useState } from "react";
import { useCardTilt } from "./CardTiltContext";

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

  float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  void main() {
    vec4 base = texture2D(uTex, vUv);

    // Noyau de Sobel 3x3 pour détecter automatiquement les contours et micro-reliefs
    float tl = luma(texture2D(uTex, vUv + vec2(-uTexelSize.x, -uTexelSize.y)).rgb);
    float tc = luma(texture2D(uTex, vUv + vec2( 0.0,          -uTexelSize.y)).rgb);
    float tr = luma(texture2D(uTex, vUv + vec2( uTexelSize.x, -uTexelSize.y)).rgb);
    float ml = luma(texture2D(uTex, vUv + vec2(-uTexelSize.x,  0.0)).rgb);
    float mr = luma(texture2D(uTex, vUv + vec2( uTexelSize.x,  0.0)).rgb);
    float bl = luma(texture2D(uTex, vUv + vec2(-uTexelSize.x,  uTexelSize.y)).rgb);
    float bc = luma(texture2D(uTex, vUv + vec2( 0.0,           uTexelSize.y)).rgb);
    float br = luma(texture2D(uTex, vUv + vec2( uTexelSize.x,  uTexelSize.y)).rgb);

    float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
    float gy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
    float edge = length(vec2(gx, gy));

    // Micro-grain brossé type Displate
    float brushed = sin(vUv.y * 420.0 + vUv.x * 18.0) * 0.035;
    vec3 N = normalize(vec3(-gx * 2.6, -gy * 2.6 + brushed, 1.0));

    // Direction lumineuse pilotée par le tilt (+ léger drift quand la carte est au repos)
    vec2 tiltOffset = (uTilt - 0.5) * 2.0;
    float drift = sin(uTime * 0.9) * 0.08;
    vec3 L = normalize(vec3(tiltOffset.x * 1.35 + drift, -tiltOffset.y * 1.15 - 0.25, 1.0));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);

    float ndoth = max(dot(N, H), 0.0);
    float spec = pow(ndoth, 26.0);
    float reliefWeight = smoothstep(0.04, 0.35, edge);

    // Balayage métallique doux sur la surface selon l'inclinaison
    float sweepPos = vUv.x * 0.8 + vUv.y * 0.35 - (uTilt.x - 0.5) * 1.15;
    float sheen = exp(-pow((sweepPos - 0.55) * 4.2, 2.0)) * 0.16;

    // Accroche spéculaire chaude or-champagne sur les reliefs + reflet acier subtil
    vec3 goldTint = vec3(1.0, 0.93, 0.72);
    vec3 silverTint = vec3(0.92, 0.96, 1.0);
    vec3 highlight = goldTint * (spec * (0.28 + reliefWeight * 0.95)) + silverTint * (sheen * (0.45 + reliefWeight * 0.65));

    vec3 outColor = clamp(base.rgb + highlight, 0.0, 1.0);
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
 * Photo avec micro-relief métallique type Displate en WebGL1 (filtre de Sobel).
 * Fallback automatique sur l'<img> classique si WebGL ou CORS indisponible.
 */
export default function HoloReliefPhoto({ src, alt }: { src: string; alt: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tiltRef = useCardTilt();
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let raf = 0;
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
        return; // CORS bloqué : on garde l'<img> de base
      }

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

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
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
