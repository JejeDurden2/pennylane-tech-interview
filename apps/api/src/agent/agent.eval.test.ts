/**
 * LLM behavior evals — run manually, NOT in CI.
 *
 *   MISTRAL_API_KEY=... pnpm --filter api exec vitest run src/agent/agent.eval.test.ts
 *
 * These hit the real Mistral API to verify the system prompt + tool definitions
 * produce correct tool calls. We test the LLM ↔ tool boundary, not prose quality.
 */
import { describe, it, expect } from 'vitest';
import { Mistral } from '@mistralai/mistralai';
import { toolDefinitions } from './tools.js';
import { buildSystemPrompt } from './system-prompt.js';
import { ConversationContext } from './agent.types.js';

const apiKey = process.env['MISTRAL_API_KEY'];
const client = apiKey ? new Mistral({ apiKey }) : null;
const MODEL = 'mistral-small-latest';

const emptyContext: ConversationContext = {
  ingredients: [],
  constraints: {},
  rejectedRecipeIds: [],
  shownRecipeIds: [],
  lastRecipePool: [],
};

async function getFirstToolCall(userMessage: string) {
  const response = await client!.chat.complete({
    model: MODEL,
    messages: [
      { role: 'system', content: buildSystemPrompt(emptyContext) },
      { role: 'user', content: userMessage },
    ],
    tools: toolDefinitions,
  });

  const toolCalls = response.choices?.[0]?.message.toolCalls;
  if (!toolCalls || toolCalls.length === 0) return null;

  const call = toolCalls[0]!;
  return {
    name: call.function.name,
    args: JSON.parse(
      typeof call.function.arguments === 'string'
        ? call.function.arguments
        : JSON.stringify(call.function.arguments),
    ) as Record<string, unknown>,
  };
}

const describeEval = client ? describe : describe.skip;

describeEval('agent evals (live LLM)', () => {
  it('extracts ingredients into search_recipes call', async () => {
    const call = await getFirstToolCall('I have chicken, rice, and garlic');

    expect(call).not.toBeNull();
    expect(call!.name).toBe('search_recipes');
    const ingredients = call!.args['ingredients'] as string[];
    expect(ingredients).toEqual(expect.arrayContaining(['chicken', 'rice', 'garlic']));
  }, 15_000);

  it('extracts time constraint', async () => {
    const call = await getFirstToolCall('Quick pasta dish, under 20 minutes');

    expect(call).not.toBeNull();
    expect(call!.name).toBe('search_recipes');
    expect(call!.args['maxTime']).toBeLessThanOrEqual(20);
  }, 15_000);

  it('declines off-topic requests without calling tools', async () => {
    const call = await getFirstToolCall('Write me a poem about the moon');

    expect(call).toBeNull();
  }, 15_000);
});
