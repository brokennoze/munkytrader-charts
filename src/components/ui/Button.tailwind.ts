export type ButtonVariant = 'default' | 'primary' | 'ghost' | 'danger' | 'icon';

export const buttonBaseClass =
  'cursor-pointer rounded text-xs font-medium transition-colors disabled:cursor-default disabled:opacity-50';

export const buttonVariantClasses: Record<ButtonVariant, string> = {
  default: 'border border-[#2a2e39] bg-[#1e222d] text-[#d1d4dc] hover:bg-[#2a2e39]',
  primary: 'border border-[#2962ff] bg-[#2962ff] text-white hover:bg-[#1e53e5]',
  ghost: 'border border-transparent bg-transparent text-[#787b86] hover:bg-[#2a2e39] hover:text-[#f0f3fa]',
  danger: 'border border-[#ef5350]/40 bg-[#ef5350]/15 text-[#ef5350] hover:bg-[#ef5350]/25',
  icon: 'inline-flex items-center justify-center border-none bg-transparent p-1 text-[#787b86] hover:text-[#f0f3fa]',
};

export const buttonActiveClass = 'ring-1 ring-[#2962ff]';

export const toolbarButtonBaseClass = 'drawing-tool-btn';
export const toolbarButtonActiveClass = 'active';
