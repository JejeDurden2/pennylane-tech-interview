'use client';

import { cn } from '@/lib/utils';
import type { Message } from '@/lib/types';
import { RecipeCard } from './recipe-card';

function FormattedText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

interface ChatMessageProps {
  message: Message;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className={cn('animate-in fade-in slide-in-from-bottom-2 duration-300 fill-mode-both flex', isUser ? 'justify-end' : 'justify-start')}>
      <div className="flex max-w-[80%] flex-col">
        <div
          className={cn(
            'rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap',
            isUser
              ? 'bg-accent text-accent-foreground rounded-br-md'
              : 'bg-secondary text-secondary-foreground rounded-bl-md',
          )}
        >
          {isUser ? message.content : <FormattedText text={message.content} />}
        </div>
        {!isUser && message.recipes && message.recipes.length > 0 && (
          <div className="mt-2 flex flex-col gap-2">
            {message.recipes.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
