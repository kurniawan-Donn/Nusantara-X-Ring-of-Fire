-- CreateTable
CREATE TABLE "March" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "cityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "troops" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "times" TEXT NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "targetX" INTEGER NOT NULL,
    "targetY" INTEGER NOT NULL,
    "nodeId" TEXT,
    "gatherResource" TEXT,
    "gatherLevel" INTEGER,
    "gatherAmount" INTEGER,
    "gatherStartedAt" DATETIME,
    "cargoFood" INTEGER NOT NULL DEFAULT 0,
    "cargoObsidian" INTEGER NOT NULL DEFAULT 0,
    "cargoSulfur" INTEGER NOT NULL DEFAULT 0,
    "cargoGeothermal" INTEGER NOT NULL DEFAULT 0,
    "revealedIndex" INTEGER NOT NULL DEFAULT 0,
    "recalled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "March_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "March_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NodeRespawn" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "zone" TEXT NOT NULL,
    "dueAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Report_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "March_endsAt_idx" ON "March"("endsAt");

-- CreateIndex
CREATE INDEX "March_playerId_idx" ON "March"("playerId");

-- CreateIndex
CREATE INDEX "March_nodeId_idx" ON "March"("nodeId");

-- CreateIndex
CREATE INDEX "NodeRespawn_dueAt_idx" ON "NodeRespawn"("dueAt");

-- CreateIndex
CREATE INDEX "Report_playerId_createdAt_idx" ON "Report"("playerId", "createdAt");

