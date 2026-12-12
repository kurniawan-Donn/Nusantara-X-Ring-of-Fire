-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "cityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "level" INTEGER,
    "count" INTEGER NOT NULL DEFAULT 1,
    "at" DATETIME NOT NULL,
    CONSTRAINT "ActivityLog_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "QuestState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "activatedAt" DATETIME NOT NULL,
    "completedAt" DATETIME,
    "claimedAt" DATETIME,
    "migrated" BOOLEAN NOT NULL DEFAULT false,
    "progress" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "QuestState_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChapterState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "openedAt" DATETIME NOT NULL,
    "completedAt" DATETIME,
    "claimedAt" DATETIME,
    "migrated" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "ChapterState_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ActivityLog_playerId_at_idx" ON "ActivityLog"("playerId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "QuestState_playerId_questId_key" ON "QuestState"("playerId", "questId");

-- CreateIndex
CREATE UNIQUE INDEX "ChapterState_playerId_chapterId_key" ON "ChapterState"("playerId", "chapterId");

-- CreateIndex
CREATE INDEX "MarketTrade_cityId_createdAt_idx" ON "MarketTrade"("cityId", "createdAt");

