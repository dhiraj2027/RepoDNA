CREATE TABLE "Repository" (
 "id" TEXT PRIMARY KEY, "url" TEXT NOT NULL UNIQUE,
 "branch" TEXT NOT NULL, "description" TEXT NOT NULL, "revision" TEXT NOT NULL,
 "version" INTEGER NOT NULL, "analysis" JSONB NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Repository_updatedAt_idx" ON "Repository" ("updatedAt");
CREATE TABLE "Snapshot" (
 "id" TEXT PRIMARY KEY, "repositoryId" TEXT NOT NULL REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "revision" TEXT NOT NULL, "version" INTEGER NOT NULL, "data" JSONB NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE("repositoryId","revision","version")
);
