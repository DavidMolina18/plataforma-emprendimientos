'use client';

import { motion } from 'framer-motion';

export function BusinessSkeleton() {
  return (
    <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-carbon/40 border border-slateVeil/40">
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0.25 }}
        animate={{ opacity: [0.25, 0.55, 0.25] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        className="w-full h-full bg-gradient-to-b from-slateVeil/30 via-slateVeil/10 to-carbon"
      />
      <div className="absolute inset-x-0 bottom-0 p-4 space-y-2.5 bg-gradient-to-t from-carbon via-carbon/90 to-transparent">
        <div className="h-4 w-20 rounded-full bg-slateVeil/70" />
        <div className="h-5 w-3/4 rounded bg-slateVeil" />
        <div className="h-3.5 w-5/6 rounded bg-slateVeil/60" />
      </div>
    </div>
  );
}

