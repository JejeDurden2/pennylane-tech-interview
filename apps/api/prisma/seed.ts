/* eslint-disable no-console */
import { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

async function main() {
  const filePath = resolve(__dirname, '../../recipes-en.json');
  const raw = await readFile(filePath, 'utf-8');
  const recipes = JSON.parse(raw) as Array<Record<string, unknown>>;

  console.info(`Loaded ${recipes.length} recipes from JSON. Seed logic not yet implemented.`);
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
