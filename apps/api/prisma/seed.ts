/* eslint-disable no-console */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

interface RawRecipe {
  title: string;
  cook_time: number;
  prep_time: number;
  ingredients: string[];
  ratings: number;
  category: string;
  author: string;
  image: string;
}

async function main() {
  const filePath = resolve(__dirname, '../../../recipes-en.json');
  const raw = await readFile(filePath, 'utf-8');
  const recipes = JSON.parse(raw) as RawRecipe[];

  console.info(`Loaded ${recipes.length} recipes from JSON. Seeding...`);

  const BATCH_SIZE = 500;

  for (let i = 0; i < recipes.length; i += BATCH_SIZE) {
    const batch = recipes.slice(i, i + BATCH_SIZE).map((r) => ({
      title: r.title,
      cookTime: r.cook_time > 0 ? r.cook_time : null,
      prepTime: r.prep_time > 0 ? r.prep_time : null,
      ingredients: r.ingredients,
      ingredientsText: r.ingredients.join('|||').toLowerCase(),
      ratings: r.ratings,
      category: r.category ?? '',
      author: r.author ?? '',
      image: r.image ?? '',
    }));

    await prisma.recipe.createMany({ data: batch });
    console.info(`  Seeded ${Math.min(i + BATCH_SIZE, recipes.length)} / ${recipes.length}`);
  }

  console.info('Seeding complete.');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
