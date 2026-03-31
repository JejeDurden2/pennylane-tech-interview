-- CreateTable
CREATE TABLE "recipes" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "cook_time" INTEGER,
    "prep_time" INTEGER,
    "ingredients" TEXT[],
    "ingredients_text" TEXT NOT NULL DEFAULT '',
    "ratings" DOUBLE PRECISION NOT NULL,
    "category" TEXT NOT NULL DEFAULT '',
    "author" TEXT NOT NULL DEFAULT '',
    "image" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "recipes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recipes_category_ratings_idx" ON "recipes"("category", "ratings" DESC);

-- CreateIndex
CREATE INDEX "recipes_ratings_idx" ON "recipes"("ratings" DESC);

-- Trigram index for substring ingredient search
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "recipes_ingredients_text_trgm_idx" ON "recipes" USING GIN ("ingredients_text" gin_trgm_ops);
