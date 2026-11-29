'use client';
import { motion, MotionConfig } from 'motion/react';

/** Entrada suave al aparecer; respeta la preferencia de menos movimiento del sistema. */
export function Reveal({ children, retraso = 0, className }: { children: React.ReactNode; retraso?: number; className?: string }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={className}
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-40px' }}
        transition={{ duration: 0.4, delay: retraso, ease: 'easeOut' }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
