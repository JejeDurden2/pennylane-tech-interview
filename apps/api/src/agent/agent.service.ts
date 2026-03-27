import { Mistral } from '@mistralai/mistralai';
import { ChatCompletionRequestMessage } from '@mistralai/mistralai/models/components/chatcompletionrequest.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { config } from '../lib/config.js';
import { UpstreamError, extractErrorMessage } from '../lib/errors.js';
import { SearchResponse } from '../recipe/recipe.types.js';
import { AgentResponse, ConversationContext } from './agent.types.js';
import { getOrCreateSession } from './session.js';
import { toolDefinitions, executeTool, updateContextParams } from './tools.js';
import { buildSystemPrompt } from './system-prompt.js';

const MAX_TOOL_CALLS = 3;
const MAX_RETRIES = 1;
const MODEL = 'mistral-small-latest';
const TOP_RECIPES = 3;

const client = new Mistral({ apiKey: config.mistralApiKey });

async function callMistral(
  messages: ChatCompletionRequestMessage[],
  log: FastifyBaseLogger,
  tools?: typeof toolDefinitions,
) {
  try {
    return await client.chat.complete({
      model: MODEL,
      messages,
      ...(tools ? { tools } : {}),
    });
  } catch (err) {
    const msg = extractErrorMessage(err);
    log.error({ err: msg }, 'Mistral API call failed');
    throw new UpstreamError('Mistral', msg);
  }
}

function extractContent(content: unknown): string {
  return typeof content === 'string' ? content : '';
}

function buildResponse(
  reply: string,
  lastSearchResponse: SearchResponse | null,
  context: ConversationContext,
): AgentResponse {
  if (lastSearchResponse) {
    context.lastRecipePool = lastSearchResponse.results;
    context.shownRecipeIds = [];
  }

  const excluded = new Set([...context.shownRecipeIds, ...context.rejectedRecipeIds]);
  const available = context.lastRecipePool.filter((r) => !excluded.has(r.id));
  const nextBatch = available.slice(0, TOP_RECIPES);

  for (const r of nextBatch) {
    context.shownRecipeIds.push(r.id);
  }

  return { reply, recipes: nextBatch };
}

export async function runAgent(
  message: string,
  sessionId: string,
  prisma: PrismaClient,
  log: FastifyBaseLogger,
): Promise<AgentResponse> {
  const context = getOrCreateSession(sessionId);

  const messages: ChatCompletionRequestMessage[] = [
    { role: 'system', content: buildSystemPrompt(context) },
    { role: 'user', content: message },
  ];

  let toolCallCount = 0;
  let lastSearchResponse: SearchResponse | null = null;

  while (toolCallCount < MAX_TOOL_CALLS) {
    const response = await callMistral(messages, log, toolDefinitions);

    const choice = response.choices?.[0];
    if (!choice) {
      throw new UpstreamError('Mistral', 'no choices in response');
    }

    const assistantMessage = choice.message;
    const toolCalls = assistantMessage.toolCalls;

    if (!toolCalls || toolCalls.length === 0) {
      return buildResponse(extractContent(assistantMessage.content), lastSearchResponse, context);
    }

    messages.push({
      role: 'assistant',
      content: extractContent(assistantMessage.content),
      toolCalls: assistantMessage.toolCalls,
    });

    for (const toolCall of toolCalls) {
      toolCallCount++;
      if (toolCallCount > MAX_TOOL_CALLS) break;

      const toolName = toolCall.function.name;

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

      if (toolName === 'update_context') {
        const params = updateContextParams.parse(rawParams);
        log.info({ tool: toolName, params }, 'updating context');
        if (params.rejectRecipeIds) {
          for (const id of params.rejectRecipeIds) {
            if (!context.rejectedRecipeIds.includes(id)) {
              context.rejectedRecipeIds.push(id);
            }
          }
        }
        if (params.clearIngredients) {
          context.ingredients = [];
          context.constraints = {};
          context.rejectedRecipeIds = [];
          context.shownRecipeIds = [];
          context.lastRecipePool = [];
        }
        result = { acknowledged: true };
      } else {
        let retries = 0;

        while (retries <= MAX_RETRIES) {
          try {
            result = await executeTool(toolName, rawParams, prisma, log);

            if (toolName === 'search_recipes' && result !== null) {
              lastSearchResponse = result as SearchResponse;

              const params = rawParams as Record<string, unknown>;
              if (Array.isArray(params.ingredients)) {
                for (const ing of params.ingredients) {
                  const lower = String(ing).toLowerCase();
                  if (!context.ingredients.includes(lower)) {
                    context.ingredients.push(lower);
                  }
                }
              }
              if (typeof params.maxTime === 'number') {
                context.constraints.maxTime = params.maxTime;
              }
              if (typeof params.category === 'string') {
                context.constraints.category = params.category;
              }
              if (typeof params.minRating === 'number') {
                context.constraints.minRating = params.minRating;
              }
            }
            break;
          } catch (err) {
            retries++;
            const msg = extractErrorMessage(err);
            log.warn({ toolName, retries, err: msg }, 'tool execution failed');

            if (retries > MAX_RETRIES) {
              result = { error: `Tool ${toolName} failed: ${msg}` };
            }
          }
        }
      }

      messages.push({
        role: 'tool',
        content: JSON.stringify(result),
        toolCallId: toolCall.id ?? null,
      });
    }
  }

  log.info({ toolCallCount }, 'tool call cap reached, requesting final response');

  const finalResponse = await callMistral(messages, log);

  const finalContent = finalResponse.choices?.[0]?.message.content;
  const replyText = typeof finalContent === 'string'
    ? finalContent
    : "I couldn't find recipes matching that — could you rephrase?";

  return buildResponse(replyText, lastSearchResponse, context);
}
