import { z } from 'zod';
import { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { getRecipeById } from './recipe.service.js';

const RecipeParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const RecipeResponseSchema = z.object({
  id: z.number(),
  title: z.string(),
  ingredients: z.array(z.string()),
  cookTime: z.number().nullable(),
  prepTime: z.number().nullable(),
  rating: z.number(),
  category: z.string(),
  image: z.string(),
});

export async function recipeRoutes(app: FastifyInstance): Promise<void> {
  app.withTypeProvider<ZodTypeProvider>().get(
    '/api/recipes/:id',
    {
      schema: {
        params: RecipeParamsSchema,
        response: { 200: RecipeResponseSchema },
      },
    },
    async (request, reply) => {
      const recipe = await getRecipeById(request.params.id, app.prisma, request.log);
      return reply.send({
        id: recipe.id,
        title: recipe.title,
        ingredients: recipe.ingredients,
        cookTime: recipe.cookTime,
        prepTime: recipe.prepTime,
        rating: recipe.ratings,
        category: recipe.category,
        image: recipe.image,
      });
    },
  );
}
