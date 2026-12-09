// Reusable Badge component
import React from 'react';

const VARIANTS = {
  default: 'bg-primary/10 text-primary border border-primary/20',
  primary: 'bg-primary/10 text-primary border border-primary/20',
  secondary: 'bg-secondary text-secondary-foreground border border-transparent',
  success:
    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20',
  warning:
    'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20',
  danger:
    'bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20',
  destructive:
    'bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20',
  info:
    'bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-500/20',
  neutral: 'bg-muted text-muted-foreground border border-border/60',
  outline: 'border border-border text-foreground',
};

const SIZES = {
  xs: { px: 'px-1.5', py: 'py-0', text: 'text-[10px]', gap: 'gap-1' },
  sm: { px: 'px-2', py: 'py-0.5', text: 'text-[11px]', gap: 'gap-1' },
  md: { px: 'px-2.5', py: 'py-0.5', text: 'text-xs', gap: 'gap-1' },
  lg: { px: 'px-3', py: 'py-1', text: 'text-sm', gap: 'gap-1.5' },
};

const BASE_STYLES =
  'inline-flex items-center rounded-full whitespace-nowrap leading-tight transition-colors [&>svg]:shrink-0';

/**
 * Semantic status/label pill with consistent sizing, dark/light contrast, and class override safety.
 */
export const Badge = React.forwardRef(
  (
    {
      children,
      variant = 'default',
      size = 'md',
      icon = null,
      className = '',
      ...props
    },
    ref
  ) => {
    const sizeDef = SIZES[size] || SIZES.md;
    const variantClasses = VARIANTS[variant] || VARIANTS.default;

    // Avoid Tailwind cascade conflicts when callers pass size/font utilities via className
    const classes = [
      BASE_STYLES,
      /\bfont-/.test(className) ? '' : 'font-semibold',
      /\b(p|px)-/.test(className) ? '' : sizeDef.px,
      /\b(p|py)-/.test(className) ? '' : sizeDef.py,
      /\btext-(xs|sm|base|lg|xl|2xl|\[)/.test(className) ? '' : sizeDef.text,
      /\bgap-/.test(className) ? '' : sizeDef.gap,
      variantClasses,
      className,
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <span ref={ref} className={classes} {...props}>
        {icon && <span className="inline-flex shrink-0">{icon}</span>}
        {children}
      </span>
    );
  }
);

Badge.displayName = 'Badge';

export default Badge;
