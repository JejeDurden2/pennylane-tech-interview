'use client';

import { useCallback, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Message } from '@/lib/types';
import { sendMessage } from '@/lib/api';
import { ChatHeader } from './chat-header';
import { ChatInput } from './chat-input';
import { MessageList } from './message-list';

export function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId] = useState(() => crypto.randomUUID());
  const abortControllerRef = useRef<AbortController | null>(null);

  const hasStarted = messages.length > 0;

  const handleSend = useCallback(
    async (content: string) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const userMessage: Message = {
        id: crypto.randomUUID(),
        role: 'user',
        content,
      };

      setMessages((prev) => [...prev, userMessage]);
      setIsLoading(true);

      try {
        const response = await sendMessage(content, sessionId, controller.signal);
        const assistantMessage: Message = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: response.reply,
          recipes: response.recipes,
        };
        setMessages((prev) => [...prev, assistantMessage]);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        const errorMessage: Message = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: 'Something went wrong. Try again.',
        };
        setMessages((prev) => [...prev, errorMessage]);
      } finally {
        setIsLoading(false);
      }
    },
    [sessionId],
  );

  return (
    <main
      className={cn(
        'flex min-h-screen flex-col transition-[padding] duration-500 ease-in-out',
        hasStarted ? 'pt-0' : 'pt-[30vh]',
      )}
    >
      <ChatHeader collapsed={hasStarted} />

      {hasStarted && <MessageList messages={messages} isLoading={isLoading} />}

      <div
        className={cn(
          'mx-auto w-full max-w-2xl px-4',
          hasStarted ? 'pb-6' : 'mt-4',
        )}
      >
        {!hasStarted && (
          <p className="mb-6 text-center text-muted-foreground">
            Tell me what&apos;s in your fridge and I&apos;ll find you something to cook.
          </p>
        )}
        <ChatInput onSend={handleSend} disabled={isLoading} />
      </div>
    </main>
  );
}
