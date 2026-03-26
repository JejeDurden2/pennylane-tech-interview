---
paths:
  - "apps/web/**/*.ts"
  - "apps/web/**/*.tsx"
---

# Frontend Patterns

## API client — all calls centralized

```typescript
// src/lib/api.ts — all API calls centralized here
export async function sendMessage(message: string, sessionId: string): Promise<ChatResponse> {
  const res = await fetch(`${API_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sessionId }),
  });
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return res.json();
}
```

## Components — small, typed, no fetch

```tsx
// src/components/chat-input.tsx
interface ChatInputProps {
  onSend: (message: string) => void;
  disabled: boolean;
}

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  // ...
}
```

## Key conventions

- Small, focused components with typed props.
- No prop drilling beyond 2 levels — use composition or context.
- Show a loading skeleton immediately on message send. No blank screen while waiting.
- Abort in-flight requests if the user sends a new message before the previous response arrives.
