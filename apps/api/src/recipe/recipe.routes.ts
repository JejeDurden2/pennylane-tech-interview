import { Type, Static } from '@sinclair/typebox';
import { FastifyInstance } from 'fastify';
import { getRecipeById } from './recipe.service.js';

const RecipeParamsSchema = Type.Object({
  id: Type.Number(),
});

const RecipeResponseSchema = Type.Object({
  id: Type.Number(),
  title: Type.String(),
  ingredients: Type.Array(Type.String()),
  cookTime: Type.Union([Type.Number(), Type.Null()]),
  prepTime: Type.Union([Type.Number(), Type.Null()]),
  rating: Type.Number(),
  category: Type.String(),
  image: Type.String(),
});

export async function recipeRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: Static<typeof RecipeParamsSchema> }>(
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
