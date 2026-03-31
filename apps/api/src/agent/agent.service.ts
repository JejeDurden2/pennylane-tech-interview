import { Mistral } from '@mistralai/mistralai';
import { ChatCompletionRequestMessage } from '@mistralai/mistralai/models/components/chatcompletionrequest.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { config } from '../lib/config.js';
import { UpstreamError, extractErrorMessage } from '../lib/errors.js';
import { SearchResponse } from '../recipe/recipe.types.js';
import { AgentResponse, ConversationContext, getAvailablePool } from './agent.types.js';
import { getOrCreateSession } from './session.js';
import { toolDefinitions, executeTool, searchRecipesParams, updateContextParams } from './tools.js';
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
  toolChoice?: 'any' | 'auto',
) {
  try {
    return await client.chat.complete({
      model: MODEL,
      messages,
      ...(tools ? { tools, toolChoice: toolChoice ?? 'auto' } : {}),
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

/** Updates pool/shown state in context and returns the next batch of recipes. */
function advancePoolAndBuildResponse(
  reply: string,
  lastSearchResponse: SearchResponse | null,
  context: ConversationContext,
): AgentResponse {
  if (lastSearchResponse) {
    context.lastRecipePool = lastSearchResponse.results;
  }

  const available = getAvailablePool(context);
  const nextBatch = available.slice(0, TOP_RECIPES);

  for (const recipe of nextBatch) {
    context.shownRecipeIds.push(recipe.id);
  }

  return { reply, recipes: nextBatch };
}

export function parseToolArguments(args: unknown, toolName: string, log: FastifyBaseLogger): unknown {
  if (typeof args === 'string') {
    try {
      return JSON.parse(args);
    } catch (err) {
      log.warn({ toolName, args, err: extractErrorMessage(err) }, 'malformed tool arguments JSON');
      return {};
    }
  }
  return args;
}

export function handleUpdateContext(rawParams: unknown, context: ConversationContext, log: FastifyBaseLogger): { acknowledged: true } {
  const params = updateContextParams.parse(rawParams);
  log.info({ tool: 'update_context', params }, 'updating context');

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

  return { acknowledged: true };
}

export function updateContextFromSearch(rawParams: unknown, context: ConversationContext): void {
  const params = searchRecipesParams.parse(rawParams);

  if (params.ingredients) {
    for (const ing of params.ingredients) {
      const lower = ing.toLowerCase();
      if (!context.ingredients.includes(lower)) {
        context.ingredients.push(lower);
      }
    }
  }
  if (params.maxTime !== undefined) {
    context.constraints.maxTime = params.maxTime;
  }
  if (params.category !== undefined) {
    context.constraints.category = params.category;
  }
  if (params.minRating !== undefined) {
    context.constraints.minRating = params.minRating;
  }
}

async function executeToolWithRetry(
  toolName: string,
  rawParams: unknown,
  prisma: PrismaClient,
  log: FastifyBaseLogger,
): Promise<unknown> {
  let retries = 0;

  while (retries <= MAX_RETRIES) {
    try {
      return await executeTool(toolName, rawParams, prisma, log);
    } catch (err) {
      retries++;
      const msg = extractErrorMessage(err);
      log.warn({ toolName, retries, err: msg }, 'tool execution failed');

      if (retries > MAX_RETRIES) {
        return { error: `Tool ${toolName} failed: ${msg}` };
      }
    }
  }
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
    // Force a tool call on the first LLM turn when no recipe pool exists yet.
    // This prevents the model from skipping search_recipes and replying with
    // text like "I couldn't find anything" without ever querying the database.
    const toolChoice = toolCallCount === 0 && context.lastRecipePool.length === 0
      ? 'any' as const
      : 'auto' as const;
    const response = await callMistral(messages, log, toolDefinitions, toolChoice);

    const choice = response.choices?.[0];
    if (!choice) {
      throw new UpstreamError('Mistral', 'no choices in response');
    }

    const assistantMessage = choice.message;
    const toolCalls = assistantMessage.toolCalls;

    if (!toolCalls || toolCalls.length === 0) {
      return advancePoolAndBuildResponse(extractContent(assistantMessage.content), lastSearchResponse, context);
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
      const rawParams = parseToolArguments(toolCall.function.arguments, toolName, log);

      let result: unknown;

      // update_context is handled inline — it mutates session state only, no DB or retry needed.
      if (toolName === 'update_context') {
        result = handleUpdateContext(rawParams, context, log);
      } else {
        result = await executeToolWithRetry(toolName, rawParams, prisma, log);

        const isSearchResult = toolName === 'search_recipes'
          && result !== null
          && typeof result === 'object'
          && 'results' in result;

        if (isSearchResult) {
          lastSearchResponse = result as SearchResponse;
          updateContextFromSearch(rawParams, context);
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

  return advancePoolAndBuildResponse(replyText, lastSearchResponse, context);
}
