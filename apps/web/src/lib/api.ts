import type { ChatResponse } from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
  ) {
    super(`API error ${status}`);
    this.name = 'ApiError';
  }
}

export async function sendMessage(
  message: string,
  sessionId: string,
  signal?: AbortSignal,
): Promise<ChatResponse> {
  const res = await fetch(`${API_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sessionId }),
    signal,
  });

  if (!res.ok) throw new ApiError(res.status, await res.text());
  // fetch .json() returns unknown — cast needed until we add Zod runtime validation
  return (await res.json()) as ChatResponse;
}
