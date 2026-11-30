'use client';
// Barra fina que se llena según lo que se ha leído de la página.
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';

export function ProgresoScroll() {
  const { scrollYProgress } = useScroll();
  const escala = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.3 });
  const quieto = useReducedMotion();
  return (
    <motion.div
      aria-hidden
      style={{ scaleX: quieto ? scrollYProgress : escala }}
      className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-gradient-to-r from-marino-600 to-white"
    />
  );
}
