import { Mistral } from '@mistralai/mistralai';
import { ChatCompletionRequestMessage } from '@mistralai/mistralai/models/components/chatcompletionrequest.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { config } from '../lib/config.js';
import { UpstreamError } from '../lib/errors.js';
import { SearchResponse } from '../recipe/recipe.types.js';
import { AgentResponse } from './agent.types.js';
import { getOrCreateSession, updateSession } from './session.js';
import { toolDefinitions, executeTool } from './tools.js';
import { buildSystemPrompt } from './system-prompt.js';

const MAX_TOOL_CALLS = 3;
const MAX_RETRIES = 1;
const MODEL = 'mistral-small-latest';

export async function runAgent(
  message: string,
  sessionId: string,
  prisma: PrismaClient,
  log: FastifyBaseLogger,
): Promise<AgentResponse> {
  const context = getOrCreateSession(sessionId);
  const client = new Mistral({ apiKey: config.mistralApiKey });

  const messages: ChatCompletionRequestMessage[] = [
    { role: 'system', content: buildSystemPrompt(context) },
    { role: 'user', content: message },
  ];

  let toolCallCount = 0;
  let lastSearchResponse: SearchResponse | null = null;

  // Agent loop — iterates until the LLM produces a text response or we hit the tool call cap
  while (toolCallCount < MAX_TOOL_CALLS) {
    let response;
    try {
      response = await client.chat.complete({
        model: MODEL,
        messages,
        tools: toolDefinitions,
      });
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : 'unknown error';
      log.error({ err: errMessage }, 'Mistral API call failed');
      throw new UpstreamError('Mistral', errMessage);
    }

    const choice = response.choices?.[0];
    if (!choice) {
      throw new UpstreamError('Mistral', 'no choices in response');
    }

    const assistantMessage = choice.message;
    const toolCalls = assistantMessage.toolCalls;

    // If no tool calls, we have the final text response
    if (!toolCalls || toolCalls.length === 0) {
      if (lastSearchResponse) {
        context.lastRecipePool = lastSearchResponse.results;
      }
      updateSession(sessionId, context);

      const contentStr = typeof assistantMessage.content === 'string'
        ? assistantMessage.content
        : '';

      return {
        reply: contentStr,
        recipes: lastSearchResponse?.results.slice(0, 3) ?? context.lastRecipePool.slice(0, 3),
      };
    }

    // Add the assistant message (with tool calls) to the message history
    messages.push({
      role: 'assistant',
      content: typeof assistantMessage.content === 'string' ? assistantMessage.content : '',
      toolCalls: assistantMessage.toolCalls,
    });

    // Process each tool call
    for (const toolCall of toolCalls) {
      toolCallCount++;
      if (toolCallCount > MAX_TOOL_CALLS) break;

      const toolName = toolCall.function.name;

      // Parse arguments — the SDK may return them as a string or as an object
      let rawParams: unknown;
      const args = toolCall.function.arguments;
      if (typeof args === 'string') {
        try {
          rawParams = JSON.parse(args);
        } catch {
          rawParams = {};
        }
      } else {
        rawParams = args;
      }

      let result: unknown = null;
      let retries = 0;

      while (retries <= MAX_RETRIES) {
        try {
          result = await executeTool(toolName, rawParams, prisma, log);

          // Track search results for context update
          if (toolName === 'search_recipes' && result !== null) {
            lastSearchResponse = result as SearchResponse; // narrowing: executeTool returns SearchResponse for this tool
          }
          break;
        } catch (err) {
          retries++;
          const errMessage = err instanceof Error ? err.message : 'unknown error';
          log.warn({ toolName, retries, err: errMessage }, 'tool execution failed');

          if (retries > MAX_RETRIES) {
            // Feed error back to LLM so it can respond gracefully
            result = { error: `Tool ${toolName} failed: ${errMessage}` };
          }
        }
      }

      // Add tool result message for this tool call
      messages.push({
        role: 'tool',
        content: JSON.stringify(result),
        toolCallId: toolCall.id ?? null,
      });
    }
  }

  // Hit the tool call cap — make one final LLM call without tools to get a text response
  log.info({ toolCallCount }, 'tool call cap reached, requesting final response');

  let finalResponse;
  try {
    finalResponse = await client.chat.complete({
      model: MODEL,
      messages,
    });
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'unknown error';
    log.error({ err: errMessage }, 'Mistral API final call failed');
    throw new UpstreamError('Mistral', errMessage);
  }

  const finalContent = finalResponse.choices?.[0]?.message.content;
  const replyText = typeof finalContent === 'string'
    ? finalContent
    : "I couldn't find recipes matching that — could you rephrase?";

  if (lastSearchResponse) {
    context.lastRecipePool = lastSearchResponse.results;
  }
  updateSession(sessionId, context);

  return {
    reply: replyText,
    recipes: lastSearchResponse?.results.slice(0, 3) ?? context.lastRecipePool.slice(0, 3),
  };
}
