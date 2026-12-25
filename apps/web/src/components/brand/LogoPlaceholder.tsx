import Image from "next/image";
import { cn } from "@/lib/utils";

export interface LogoPlaceholderProps {
  size?: number;
  className?: string;
  /** Decorative by default: every usage sits next to the "EqualDoc" wordmark or a labelled link. */
  alt?: string;
}

/**
 * EqualDoc brand emblem component rendered from the square-centered
 * transparent PNG asset (`/equadoc-logo.png`).
 */
export function LogoPlaceholder({
  size = 32,
  className,
  alt = "",
}: LogoPlaceholderProps) {
  return (
    <Image
      src="/equadoc-logo.png"
      alt={alt}
      width={size}
      height={size}
      priority
      className={cn("shrink-0 object-contain", className)}
    />
  );
}
