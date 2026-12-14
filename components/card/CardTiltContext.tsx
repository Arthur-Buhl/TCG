"use client";

import { createContext, useContext, type MutableRefObject } from "react";

export type TiltState = {
  /** Position normalisée X (0 = gauche, 0.5 = centre, 1 = droite). */
  x: number;
  /** Position normalisée Y (0 = haut, 0.5 = centre, 1 = bas). */
  y: number;
};

const DEFAULT_TILT_REF: MutableRefObject<TiltState> = { current: { x: 0.5, y: 0.5 } };

export const CardTiltContext = createContext<MutableRefObject<TiltState>>(DEFAULT_TILT_REF);

export function useCardTilt() {
  return useContext(CardTiltContext);
}
