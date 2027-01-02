ALTER TABLE "Category" ADD COLUMN "coverId" TEXT, ADD COLUMN "cover" BYTEA;
CREATE UNIQUE INDEX "Category_coverId_key" ON "Category"("coverId");
INSERT INTO "Category" ("name")
SELECT DISTINCT "category" FROM "Post" WHERE trim("category") <> ''
ON CONFLICT DO NOTHING;
