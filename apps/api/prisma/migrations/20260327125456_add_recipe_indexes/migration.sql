-- CreateIndex
CREATE INDEX "recipes_category_ratings_idx" ON "recipes"("category", "ratings" DESC);

-- CreateIndex
CREATE INDEX "recipes_ratings_idx" ON "recipes"("ratings" DESC);
