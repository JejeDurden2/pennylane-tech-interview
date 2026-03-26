import type { ChatResponse } from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

const MOCK_ENABLED = true;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
  ) {
    super(`API error ${status}`);
    this.name = 'ApiError';
  }
}

const MOCK_RESPONSES: { keywords: string[]; reply: string }[] = [
  {
    keywords: ['chicken'],
    reply: [
      "Here's what I found with your chicken:\n",
      '1. **Chicken Fried Rice** (25 min) — Uses your chicken with rice and vegetables. Missing: soy sauce, sesame oil, garlic. Rated 4.8/5.\n',
      '2. **Chicken Rice Casserole** (55 min) — A hearty one-dish meal. Missing: cream of mushroom soup, cheddar cheese. Rated 4.6/5.\n',
      '3. **One-Pot Chicken and Rice** (40 min) — Simple and filling. Missing: chicken broth, onion. Rated 4.7/5.\n',
      '\nWant me to show more options, or would you like to add more ingredients to narrow things down?',
    ].join(''),
  },
  {
    keywords: ['pasta', 'spaghetti', 'noodle'],
    reply: [
      "Here's what I can make with pasta:\n",
      '1. **Garlic Butter Pasta** (15 min) — Quick and satisfying. Missing: butter, garlic, parmesan. Rated 4.7/5.\n',
      '2. **Pasta Primavera** (30 min) — Loaded with vegetables. Missing: zucchini, bell pepper, olive oil. Rated 4.5/5.\n',
      '3. **One-Pot Pasta Bolognese** (45 min) — A classic. Missing: ground beef, canned tomatoes, onion. Rated 4.9/5.\n',
      '\nWant to narrow it down? Tell me what else you have or any time constraints.',
    ].join(''),
  },
  {
    keywords: ['beef', 'steak'],
    reply: [
      "Here are some beef recipes:\n",
      '1. **Beef Stir Fry** (20 min) — Fast weeknight dinner. Missing: soy sauce, broccoli, garlic. Rated 4.6/5.\n',
      '2. **Slow Cooker Beef Stew** (4h 15 min) — Set it and forget it. Missing: potatoes, carrots, onion. Rated 4.8/5.\n',
      '3. **Beef Tacos** (25 min) — Crowd pleaser. Missing: taco shells, lettuce, cheese. Rated 4.7/5.\n',
      '\nAny dietary preferences or time limits I should know about?',
    ].join(''),
  },
];

const DEFAULT_REPLY = [
  "Based on what you have, here are some ideas:\n",
  '1. **Simple Veggie Stir Fry** (20 min) — Quick and healthy. Missing: soy sauce, garlic, sesame oil. Rated 4.5/5.\n',
  '2. **Egg Fried Rice** (15 min) — A pantry staple. Missing: eggs, rice, green onions. Rated 4.6/5.\n',
  '3. **Tomato Soup** (30 min) — Comfort in a bowl. Missing: canned tomatoes, onion, cream. Rated 4.7/5.\n',
  '\nTell me more about what you have and I can find better matches.',
].join('');

function getMockReply(message: string): string {
  const lower = message.toLowerCase();
  const match = MOCK_RESPONSES.find((r) => r.keywords.some((k) => lower.includes(k)));
  return match?.reply ?? DEFAULT_REPLY;
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    function onAbort() {
      clearTimeout(timer);
      reject(signal!.reason);
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function sendMessage(
  message: string,
  sessionId: string,
  signal?: AbortSignal,
): Promise<ChatResponse> {
  if (MOCK_ENABLED) {
    await delay(800, signal);
    return { reply: getMockReply(message), recipes: [], sessionId };
  }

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
