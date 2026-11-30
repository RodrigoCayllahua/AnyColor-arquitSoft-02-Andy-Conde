'use client';
import { motion, MotionConfig } from 'motion/react';

/** Entrada suave al aparecer; respeta la preferencia de menos movimiento del sistema. */
export function Reveal({ children, retraso = 0, className }: { children: React.ReactNode; retraso?: number; className?: string }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={className}
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-40px' }}
        transition={{ duration: 0.45, delay: retraso, ease: [0.23, 1, 0.32, 1] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
