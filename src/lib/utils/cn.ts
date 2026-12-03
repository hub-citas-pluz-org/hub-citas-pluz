import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/* Une clases de Tailwind sin duplicados (patrón de shadcn/ui). */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
