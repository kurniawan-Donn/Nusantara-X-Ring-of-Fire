-- CreateTable
CREATE TABLE "DailyState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "gameDay" INTEGER NOT NULL,
    "windowStart" DATETIME NOT NULL,
    "hqLevel" INTEGER NOT NULL,
    "claimed" TEXT NOT NULL DEFAULT '[]',
    "points" INTEGER NOT NULL DEFAULT 0,
    "autoGranted" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "DailyState_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "DailyState_playerId_gameDay_key" ON "DailyState"("playerId", "gameDay");

