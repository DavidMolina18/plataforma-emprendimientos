'use client';

import React, { type ReactNode } from 'react';
import { motion, useIsPresent, useReducedMotion } from 'framer-motion';

export function authControlsMotion(reduced: boolean) {
  return {
    initial: { opacity: 0, y: reduced ? 0 : -6 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: reduced ? 0 : 6 },
    transition: { duration: reduced ? 0 : 0.25, ease: 'easeInOut' as const },
  };
}

export function AuthControlsTransition({ children, className }: {
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const present = useIsPresent();
  return (
    <motion.div
      {...authControlsMotion(Boolean(reduced))}
      className={className}
      inert={!present}
      aria-hidden={!present || undefined}
    >
      {children}
    </motion.div>
  );
}
