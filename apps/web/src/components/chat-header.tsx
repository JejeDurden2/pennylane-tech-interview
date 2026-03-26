import { cn } from '@/lib/utils';

interface ChatHeaderProps {
  collapsed: boolean;
}

export function ChatHeader({ collapsed }: ChatHeaderProps) {
  return (
    <header
      className={cn(
        'w-full transition-all duration-500 ease-out',
        collapsed ? 'border-b border-border py-4 px-6' : 'py-0 text-center',
      )}
    >
      <h1
        className={cn(
          'font-serif tracking-tight transition-all duration-500 ease-out',
          collapsed ? 'text-lg' : 'text-5xl mb-3',
        )}
      >
        Recipe AI
      </h1>
    </header>
  );
}
