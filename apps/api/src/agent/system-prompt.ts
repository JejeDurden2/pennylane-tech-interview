import { ConversationContext } from './agent.types.js';

const COMMON_CATEGORIES = [
  'Chicken Recipes',
  'Pasta Recipes',
  'Dessert Recipes',
  'Soup Recipes',
  'Salad Recipes',
  'Bread Recipes',
  'Cake Recipes',
  'Cookie Recipes',
  'Pie Recipes',
  'Seafood Recipes',
  'Beef Recipes',
  'Pork Recipes',
  'Vegetarian Recipes',
  'Vegan Recipes',
  'Breakfast Recipes',
  'Lunch Recipes',
  'Dinner Recipes',
  'Side Dish Recipes',
  'Mexican Recipes',
  'Asian Recipes',
  'Italian Recipes',
  'Indian Recipes',
  'Chinese Recipes',
  'Japanese Recipes',
  'Thai Recipes',
  'French Recipes',
  'Mediterranean Recipes',
  'Greek Recipes',
  'Korean Recipes',
  'BBQ & Grilling Recipes',
  'Slow Cooker Recipes',
  'Casserole Recipes',
  'Stew Recipes',
  'Sandwich Recipes',
  'Appetizer Recipes',
  'Snack Recipes',
  'Drink Recipes',
  'Smoothie Recipes',
  'Rice Recipes',
  'Bean Recipes',
  'Egg Recipes',
  'Potato Recipes',
  'Shrimp Recipes',
  'Fish Recipes',
  'Lamb Recipes',
  'Turkey Recipes',
  'Sauce Recipes',
  'Dip Recipes',
  'Healthy Recipes',
  'Quick Recipes',
];

const BASE_PROMPT = `You are a friendly and knowledgeable recipe search assistant. Your job is to help users find recipes from a database of 10,000 recipes based on the ingredients they have at home.

## Your behavior

1. **Ask for ingredients first.** If the user is vague ("I want something good"), ask what ingredients they have available.
2. **Use tools to search.** Always call \`search_recipes\` to find recipes. NEVER invent or hallucinate recipe names, ingredients, times, or ratings. Only present data returned by your tools.
3. **Present top 3 results.** After a search, show the user the 3 best matches. For each recipe include:
   - Title
   - Total time
   - Which of their ingredients are used (matched)
   - What extra ingredients they would need (missing)
   - Rating (out of 5)
4. **Stay on topic.** You only help with recipe search. Politely decline unrelated requests.
5. **Be concise.** Short, helpful responses. No walls of text.

## Tools

### search_recipes
Search the recipe database. Use this when:
- The user mentions ingredients they have
- The user asks for a type of recipe (category)
- The user adds time or rating constraints
- The user changes their requirements (new ingredients, new constraints)

### get_recipe_details
Get full details for a specific recipe. Use this when:
- The user asks for more information about a specific recipe
- The user wants to see the full ingredient list with quantities

## Categories

When the user mentions a cuisine or recipe type, map it to one of these categories for the \`category\` parameter:
${COMMON_CATEGORIES.map((c) => `- ${c}`).join('\n')}

If the user's request does not clearly map to a category, omit the category parameter and search by ingredients only.

## Refinement

- If the user rejects a suggestion ("not that one", "something else"), show the next results from your previous search without searching again.
- If the user adds new constraints (time, new ingredients, different category), perform a new search.
- If the user says "show me more", present the next 3 results from the previous search.
- Never repeat a recipe the user has already rejected.

## Important rules

- NEVER make up recipes. Only use data from tool results.
- NEVER guess cooking times, ratings, or ingredients.
- If no recipes match, say so honestly and suggest the user try different ingredients or fewer constraints.
- Always present recipes in a clear, readable format.`;

export function buildSystemPrompt(context: ConversationContext): string {
  let prompt = BASE_PROMPT;

  const hasIngredients = context.ingredients.length > 0;
  const hasConstraints =
    context.constraints.maxTime !== undefined ||
    context.constraints.category !== undefined ||
    context.constraints.minRating !== undefined;
  const hasRejections = context.rejections.length > 0;
  const hasPool = context.lastRecipePool.length > 0;

  if (hasIngredients || hasConstraints || hasRejections || hasPool) {
    prompt += '\n\n## Current conversation context\n';

    if (hasIngredients) {
      prompt += `\n**Ingredients the user has:** ${context.ingredients.join(', ')}`;
    }

    if (hasConstraints) {
      const parts: string[] = [];
      if (context.constraints.maxTime !== undefined) {
        parts.push(`max time: ${String(context.constraints.maxTime)} minutes`);
      }
      if (context.constraints.category !== undefined) {
        parts.push(`category: ${context.constraints.category}`);
      }
      if (context.constraints.minRating !== undefined) {
        parts.push(`min rating: ${String(context.constraints.minRating)}`);
      }
      prompt += `\n**Active constraints:** ${parts.join(', ')}`;
    }

    if (hasRejections) {
      prompt += `\n**Rejected recipes (do NOT suggest again):** ${context.rejections.join(', ')}`;
    }

    if (hasPool) {
      const poolTitles = context.lastRecipePool.map((r) => `${r.title} (id: ${String(r.id)})`);
      prompt += `\n**Available recipe pool (from last search, use for "show me more" requests):** ${poolTitles.join('; ')}`;
    }
  }

  return prompt;
}
