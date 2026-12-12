-- CreateTable
CREATE TABLE "AchievementClaim" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "achievementId" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "claimedAt" DATETIME NOT NULL,
    CONSTRAINT "AchievementClaim_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "AchievementClaim_playerId_achievementId_tier_key" ON "AchievementClaim"("playerId", "achievementId", "tier");

