/** Shared motion presets so micro-interactions share one spring and respect
 * prefers-reduced-motion, per docs/research/modern-design-components.md §4.1. */
import { type Transition } from "motion/react";

export const SPRING_MICRO: Transition = { type: "spring", stiffness: 420, damping: 34 };

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const DIALOG_TRANSITION: Transition = { duration: 0.18, ease: EASE_OUT_EXPO };
