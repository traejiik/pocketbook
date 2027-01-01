import { cn } from '@/lib/utils';
import { hexToRgba, initials, readableOn } from '@/lib/colors';

interface CategoryAvatarProps {
  name: string;
  /** Six-digit hex category colour. */
  color: string;
  size?: number;
  /** The colour itself behind dark or light letters. `className` gives the corners. */
  solid?: boolean;
  className?: string;
}

// Round, tinted badge with 2-letter mono initials — used in transaction and
// recent-activity rows (v5), and at 52px beside the name in the category form,
// where a name not typed yet shows as a dot.
export function CategoryAvatar({ name, color, size = 36, solid = false, className }: CategoryAvatarProps) {
  const letters = initials(name);
  return (
    <span
      className={cn(
        'rounded-full flex items-center justify-center shrink-0',
        solid && (readableOn(color) === 'dark' ? 'text-foreground dark:text-background' : 'text-background dark:text-foreground'),
        className,
      )}
      style={solid ? { width: size, height: size, background: color } : { width: size, height: size, background: hexToRgba(color, 0.14), color }}
      aria-hidden
    >
      {letters ? (
        <span className={solid ? 'text-[13px] font-semibold' : 'mono font-bold'} style={solid ? undefined : { fontSize: size <= 28 ? '9px' : size >= 48 ? '18px' : '10.5px' }}>
          {letters}
        </span>
      ) : (
        <span className={cn('size-3.5 rounded-full', solid && 'bg-current')} style={solid ? undefined : { background: color }} />
      )}
    </span>
  );
}
