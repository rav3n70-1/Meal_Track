// Loading spinner component with animated BrandLogo for page/section loading states
import React from 'react';
import { motion } from 'framer-motion';
import BrandLogo from './BrandLogo';

const Loading = ({ size = 'md', text = 'Loading...' }) => {
  if (size === 'sm') {
    return (
      <div className="flex flex-col items-center justify-center gap-2">
        <motion.div
          className="w-4 h-4 border-2 border-primary/20 border-t-primary rounded-full"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
        />
        {text && <p className="text-xs text-muted-foreground">{text}</p>}
      </div>
    );
  }

  const logoSize = size === 'lg' ? 'lg' : 'md';

  return (
    <div className="flex flex-col items-center justify-center gap-4">
      <BrandLogo variant="loader" size={logoSize} />
      {text && <p className="text-sm font-medium text-muted-foreground animate-pulse">{text}</p>}
    </div>
  );
};

export default Loading;
