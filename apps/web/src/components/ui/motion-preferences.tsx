"use client";

import { MotionConfig } from "framer-motion";

/**
 * Makes every Framer Motion animation follow the OS "reduce motion" setting.
 * CSS `prefers-reduced-motion` rules do not reach JS-driven animations.
 */
export function MotionPreferences({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
