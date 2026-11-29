import { motion, spring } from './motion';

// The Cogni logo, used wherever the app shows an icon.
export default function DwenLogo({ size = 28, working = false, className = '' }) {
  return (
    <motion.span
      className={`inline-flex shrink-0 select-none items-center justify-center overflow-hidden ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.23 }}
      animate={working ? { scale: [1, 1.1, 1] } : { scale: 1 }}
      transition={working ? { repeat: Infinity, duration: 1.4, ease: 'easeInOut' } : spring}
    >
      <img src="/cogni-icon.svg" alt="" width={size} height={size} draggable="false" className="h-full w-full" />
    </motion.span>
  );
}
