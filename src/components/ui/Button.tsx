/* Botón con variantes (patrón de shadcn/ui con class-variance-authority). */
import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/utils/cn';
import { Icon, type IconName } from './Icon';

const buttonVariants = cva('btn', {
  variants: {
    variant: {
      primary: 'btn-primary',
      ghost: 'btn-ghost',
      danger: 'btn-danger',
      dangerGhost: 'btn-danger-ghost',
      wa: 'btn-wa',
      waGhost: 'btn-wa-ghost',
      icon: 'btn-icon'
    },
    size: { md: '', sm: 'btn-sm', lg: 'btn-lg' },
    block: { true: 'btn-block', false: '' }
  },
  defaultVariants: { variant: 'ghost', size: 'md', block: false }
});

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  icon?: IconName;
  children?: ReactNode;
  on?: boolean;
}

export function Button({ variant, size, block, icon, children, className, on, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size, block }), on && 'is-on', className)} {...rest}>
      {icon ? <Icon name={icon} /> : null}
      {children !== undefined ? <span>{children}</span> : null}
    </button>
  );
}
