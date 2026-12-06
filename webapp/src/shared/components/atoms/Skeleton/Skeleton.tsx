import { cn } from '@/shared/lib/utils';
import { SkeletonProps } from './Skeleton.types';

const variantMap = {
  circle: 'py-4 rounded-full',
  rect: 'py-4 rounded-none', // O rounded-lg dependiendo del diseño de tus cards
  text: 'py-4 rounded-md',   // Estándar para simular texto o botones,
  input: 'py-4'
};

export const Skeleton = ({
  variant = 'text',
  className,
  ...props
}: SkeletonProps) => {
  return (
    <div
      className={cn(
        'skeleton', // Clase mágica de DaisyUI (bg-base-300 + animate-pulse)
        variantMap[variant],
        className
      )}
      {...props}
    />
  );
};

/** Skeleton rows for lists and tables (avatar + text columns). */
export function SkeletonRows({
  rows = 5,
  columns = 4,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div className={cn('space-y-3', className)}>
      {Array.from({ length: rows }).map((_, row) => (
        <div key={row} className="flex items-center gap-3">
          <Skeleton variant="circle" className="h-9 w-9 shrink-0" />
          {Array.from({ length: columns }).map((_, column) => (
            <Skeleton
              key={column}
              variant="text"
              className={cn('h-4', column === 0 ? 'w-1/3' : 'flex-1')}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
