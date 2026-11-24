import Image from "next/image";
import { cn } from "@/lib/utils";

export interface LogoPlaceholderProps {
  size?: number;
  className?: string;
}

/**
 * Equadoc brand emblem component rendered from the square-centered
 * transparent PNG asset (`/equadoc-logo.png`).
 */
export function LogoPlaceholder({
  size = 32,
  className,
}: LogoPlaceholderProps) {
  return (
    <Image
      src="/equadoc-logo.png"
      alt="Equadoc"
      width={size}
      height={size}
      priority
      className={cn("shrink-0 object-contain", className)}
    />
  );
}
