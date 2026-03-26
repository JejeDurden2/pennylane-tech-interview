'use client';

import { cn } from '@/lib/utils';
import type { Message } from '@/lib/types';

interface ChatMessageProps {
  message: Message;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className={cn('animate-in fade-in slide-in-from-bottom-2 duration-300 fill-mode-both flex', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap',
          isUser
            ? 'bg-accent text-accent-foreground rounded-br-md'
            : 'bg-secondary text-secondary-foreground rounded-bl-md',
        )}
      >
        {message.content}
      </div>
    </div>
  );
}
