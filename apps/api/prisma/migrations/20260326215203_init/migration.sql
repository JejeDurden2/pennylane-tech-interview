-- CreateTable
CREATE TABLE "recipes" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "cook_time" INTEGER,
    "prep_time" INTEGER,
    "ingredients" TEXT[],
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
