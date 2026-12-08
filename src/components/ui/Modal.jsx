// Reusable Modal component (mobile bottom-sheet friendly, safe-area aware)
import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

const Modal = ({ 
  isOpen, 
  onClose, 
  title, 
  children,
  footer,
  size = 'md',
  className = ''
}) => {
  // Close on escape key
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const sizes = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-lg',
    lg: 'sm:max-w-2xl',
    xl: 'sm:max-w-4xl',
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
          />

          {/* Modal Container - bottom-anchored sheet on mobile, centered dialog on sm+ */}
          <div
            onClick={onClose}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 24 }}
              transition={{ duration: 0.18 }}
              className={`relative w-full ${sizes[size] || sizes.md} max-h-[92dvh] sm:max-h-[90dvh] bg-card rounded-t-2xl sm:rounded-xl shadow-2xl border border-border overflow-hidden flex flex-col ${className}`}
            >
              {/* Subtle mobile drag handle indicator */}
              <div className="sm:hidden flex justify-center pt-2 pb-0.5 flex-shrink-0">
                <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-4 py-3 sm:p-6 sm:pb-4 border-b border-border flex-shrink-0">
                <h2 className="text-base sm:text-xl font-semibold leading-snug pr-2">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="p-2 -mr-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Content - Scrollable */}
              <div
                className={`p-4 sm:p-6 overflow-y-auto flex-1 overscroll-contain ${
                  !footer ? 'pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6' : ''
                }`}
              >
                {children}
              </div>

              {/* Footer */}
              {footer && (
                <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-6 sm:pt-4 border-t border-border flex-shrink-0 bg-card">
                  {footer}
                </div>
              )}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
};

export default Modal;
