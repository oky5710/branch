-- CreateTable
CREATE TABLE "Autosave" (
    "id" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "postId" TEXT,
    "baseVersion" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "savedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Autosave_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Autosave_owner_postId_key" ON "Autosave"("owner", "postId");

-- AddForeignKey
ALTER TABLE "Autosave" ADD CONSTRAINT "Autosave_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

