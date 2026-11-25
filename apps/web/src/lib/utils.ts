import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merges Tailwind classes cleanly without style conflicts.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Checks whether the app is configured to run in local synthetic fallback mode (SSOT R-03).
 */
export function isDemoFallbackMode(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_FALLBACK_MODE !== "false";
}
