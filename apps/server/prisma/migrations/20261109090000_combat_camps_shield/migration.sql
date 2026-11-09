-- AlterTable
ALTER TABLE "City" ADD COLUMN "shieldUntil" DATETIME;

-- CreateTable
CREATE TABLE "AshCamp" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "zone" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "garrison" TEXT NOT NULL,
    "lastBattleAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_March" (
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
    "targetKind" TEXT,
    "targetId" TEXT,
    "targetPlayerId" TEXT,
    "wounded" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "March_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "March_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_March" ("cargoFood", "cargoGeothermal", "cargoObsidian", "cargoSulfur", "cityId", "createdAt", "endsAt", "gatherAmount", "gatherLevel", "gatherResource", "gatherStartedAt", "id", "kind", "nodeId", "path", "playerId", "recalled", "revealedIndex", "startsAt", "status", "targetX", "targetY", "times", "troops") SELECT "cargoFood", "cargoGeothermal", "cargoObsidian", "cargoSulfur", "cityId", "createdAt", "endsAt", "gatherAmount", "gatherLevel", "gatherResource", "gatherStartedAt", "id", "kind", "nodeId", "path", "playerId", "recalled", "revealedIndex", "startsAt", "status", "targetX", "targetY", "times", "troops" FROM "March";
DROP TABLE "March";
ALTER TABLE "new_March" RENAME TO "March";
CREATE INDEX "March_endsAt_idx" ON "March"("endsAt");
CREATE INDEX "March_playerId_idx" ON "March"("playerId");
CREATE INDEX "March_nodeId_idx" ON "March"("nodeId");
CREATE INDEX "March_targetPlayerId_idx" ON "March"("targetPlayerId");
CREATE TABLE "new_NodeRespawn" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL DEFAULT 'resource',
    "zone" TEXT NOT NULL,
    "dueAt" DATETIME NOT NULL
);
INSERT INTO "new_NodeRespawn" ("dueAt", "id", "zone") SELECT "dueAt", "id", "zone" FROM "NodeRespawn";
DROP TABLE "NodeRespawn";
ALTER TABLE "new_NodeRespawn" RENAME TO "NodeRespawn";
CREATE INDEX "NodeRespawn_dueAt_idx" ON "NodeRespawn"("dueAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "AshCamp_x_y_key" ON "AshCamp"("x", "y");

