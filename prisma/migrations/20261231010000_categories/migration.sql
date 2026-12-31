CREATE TABLE "Category" ("name" TEXT PRIMARY KEY);

INSERT INTO "Category" ("name")
SELECT DISTINCT trim("category") FROM "Post" WHERE trim("category") <> ''
UNION SELECT '일상';
