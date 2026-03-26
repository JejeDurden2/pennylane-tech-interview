-- CreateTable
CREATE TABLE "recipes" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "cook_time" INTEGER,
    "prep_time" INTEGER,
    "ingredients" TEXT[],
    "ratings" DOUBLE PRECISION NOT NULL,
    "cuisine" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "author" TEXT NOT NULL DEFAULT '',
    "image" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "recipes_pkey" PRIMARY KEY ("id")
);
