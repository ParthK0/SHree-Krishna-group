import React from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';

/**
 * Top-edge reading/scroll progress bar driven by page scroll position.
 */
export const ScrollProgressBar: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#0B3A66] via-[#F5B51B] to-[#0B3A66] origin-left z-[60] pointer-events-none"
    />
  );
};

