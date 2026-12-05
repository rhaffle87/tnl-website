/** Shared motion presets synced with root `--signal-*` tokens and
 * respecting `prefers-reduced-motion`. */
import { type Transition } from "motion/react";

export const SPRING_MICRO: Transition = { type: "spring", stiffness: 420, damping: 34 };

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const SIGNAL_EASE = EASE_OUT_EXPO;
export const SIGNAL_EASE_LEAVE: [number, number, number, number] = [0.4, 0, 1, 1];

export const SIGNAL_DUR_ENTER = 0.68;
export const SIGNAL_DUR_LEAVE = 0.28;
export const SIGNAL_RISE = 12;
export const SIGNAL_STAGGER = 0.065;

export const DIALOG_TRANSITION: Transition = { duration: 0.24, ease: SIGNAL_EASE };
export const DIALOG_EXIT_TRANSITION: Transition = { duration: 0.18, ease: SIGNAL_EASE_LEAVE };
