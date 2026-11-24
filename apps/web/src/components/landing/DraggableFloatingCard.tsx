"use client";

import React, { useState } from "react";
import { motion, useMotionValue, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface DraggableFloatingCardProps {
  children: React.ReactNode;
  /** Absolute positioning + card width, e.g. "top-[10%] left-[12px] xl:left-[34px] w-[236px]" */
  className?: string;
  /** Transform origin for responsive viewport scaling on the inner visual layer */
  scaleOriginClass?: string;
  /** Default resting rotation angle in degrees (replaces static Tailwind rotate-* classes) */
  initialRotate: number;
  /** Staggered entrance delay in seconds (0.45 - 0.95) */
  entranceDelay: number;
  /** Asynchronous idle float cycle duration in seconds (4.6 - 6.2) */
  floatDuration?: number;
  /** Vertical idle float travel in pixels (6 - 10) */
  floatY?: number;
  /** Drag boundary container ref */
  constraintsRef: React.RefObject<HTMLElement | null>;
  /** Dynamic z-index controlled by parent HeroSectionClient */
  zIndex: number;
  onBringToFront: () => void;
}

/**
 * 3-Layer Tactile Editorial Draggable Card:
 * 1. Outer motion.div  -> Drag (1:1 screen px via x/y motion values), dynamic zIndex, entrance spring & whileDrag tilt
 * 2. Middle motion.div -> Organic asynchronous idle floating (pauses immediately on drag or reduced motion)
 * 3. Inner div         -> Responsive viewport scale (lg/xl/2xl) & tactile drop-shadow lift without cursor drift
 */
export function DraggableFloatingCard({
  children,
  className = "",
  scaleOriginClass = "origin-center",
  initialRotate,
  entranceDelay,
  floatDuration = 5.2,
  floatY = 8,
  constraintsRef,
  zIndex,
  onBringToFront,
}: DraggableFloatingCardProps) {
  const [isDragging, setIsDragging] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const stopFloating = isDragging || Boolean(shouldReduceMotion);

  return (
    <motion.div
      drag
      dragConstraints={constraintsRef}
      dragElastic={0.14}
      dragMomentum={true}
      dragTransition={{
        power: 0.2,
        timeConstant: 220,
        bounceStiffness: 280,
        bounceDamping: 26,
      }}
      onPointerDown={onBringToFront}
      onDragStart={() => {
        setIsDragging(true);
        onBringToFront();
      }}
      onDragEnd={() => setIsDragging(false)}
      style={{ x, y, zIndex }}
      initial={
        shouldReduceMotion
          ? { opacity: 0, rotate: initialRotate }
          : {
              opacity: 0,
              scale: 0.86,
              rotate: initialRotate + (initialRotate > 0 ? -6 : 6),
            }
      }
      animate={{
        opacity: 1,
        scale: 1,
        rotate: initialRotate,
      }}
      transition={
        shouldReduceMotion
          ? { duration: 0.25 }
          : {
              type: "spring",
              stiffness: 260,
              damping: 22,
              mass: 0.9,
              delay: entranceDelay,
            }
      }
      whileHover={
        shouldReduceMotion
          ? undefined
          : {
              scale: 1.04,
              transition: { type: "spring", stiffness: 400, damping: 24 },
            }
      }
      whileDrag={
        shouldReduceMotion
          ? { cursor: "grabbing" }
          : {
              scale: 1.06,
              rotate: 0,
              cursor: "grabbing",
            }
      }
      aria-hidden="true"
      className={cn(
        "pointer-events-auto absolute select-none touch-none cursor-grab active:cursor-grabbing",
        className
      )}
    >
      {/* MIDDLE LAYER: Isolated idle floating transform (never conflicts with outer drag x/y) */}
      <motion.div
        animate={
          stopFloating
            ? { y: 0, rotate: 0 }
            : {
                y: [-floatY / 2, floatY / 2, -floatY / 2],
                rotate: [-0.8, 0.8, -0.8],
              }
        }
        transition={
          stopFloating
            ? { duration: 0.2 }
            : {
                duration: floatDuration,
                repeat: Infinity,
                ease: "easeInOut",
                delay: entranceDelay + 0.35,
              }
        }
      >
        {/* INNER LAYER: Responsive viewport scale + silhouette-hugging tactile lift shadow */}
        <div
          className={cn(
            "transition-[filter] duration-300 lg:scale-[0.84] xl:scale-95 2xl:scale-100",
            scaleOriginClass,
            isDragging
              ? "drop-shadow-[0_26px_42px_rgba(11,93,107,0.22)]"
              : "hover:drop-shadow-[0_14px_24px_rgba(22,24,26,0.12)]"
          )}
        >
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}
