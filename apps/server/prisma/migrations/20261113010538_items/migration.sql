-- AlterTable
ALTER TABLE "Player" ADD COLUMN "inventorySeenAt" DATETIME;

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "expiresAt" DATETIME,
    "expiryKey" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InventoryItem_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ItemOperation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "reference" TEXT,
    "idempotencyKey" TEXT,
    "result" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ItemOperation_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ItemLedger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "operationId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "balance" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ItemLedger_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "ItemOperation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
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
    "gatherMultiplier" REAL NOT NULL DEFAULT 1,
    "gatherMaterial" BOOLEAN NOT NULL DEFAULT false,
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
    "eruptionLosses" TEXT NOT NULL DEFAULT '[]',
    "eruptionPending" REAL NOT NULL DEFAULT 0,
    "pointExpired" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "March_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "March_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_March" ("cargoFood", "cargoGeothermal", "cargoObsidian", "cargoSulfur", "cityId", "createdAt", "endsAt", "eruptionLosses", "eruptionPending", "gatherAmount", "gatherLevel", "gatherMultiplier", "gatherResource", "gatherStartedAt", "id", "kind", "nodeId", "path", "playerId", "pointExpired", "recalled", "revealedIndex", "startsAt", "status", "targetId", "targetKind", "targetPlayerId", "targetX", "targetY", "times", "troops", "wounded") SELECT "cargoFood", "cargoGeothermal", "cargoObsidian", "cargoSulfur", "cityId", "createdAt", "endsAt", "eruptionLosses", "eruptionPending", "gatherAmount", "gatherLevel", "gatherMultiplier", "gatherResource", "gatherStartedAt", "id", "kind", "nodeId", "path", "playerId", "pointExpired", "recalled", "revealedIndex", "startsAt", "status", "targetId", "targetKind", "targetPlayerId", "targetX", "targetY", "times", "troops", "wounded" FROM "March";
DROP TABLE "March";
ALTER TABLE "new_March" RENAME TO "March";
CREATE INDEX "March_endsAt_idx" ON "March"("endsAt");
CREATE INDEX "March_playerId_idx" ON "March"("playerId");
CREATE INDEX "March_nodeId_idx" ON "March"("nodeId");
CREATE INDEX "March_targetPlayerId_idx" ON "March"("targetPlayerId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "InventoryItem_playerId_idx" ON "InventoryItem"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_playerId_itemId_expiryKey_key" ON "InventoryItem"("playerId", "itemId", "expiryKey");

-- CreateIndex
CREATE INDEX "ItemOperation_playerId_createdAt_idx" ON "ItemOperation"("playerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ItemOperation_playerId_idempotencyKey_key" ON "ItemOperation"("playerId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "ItemLedger_playerId_createdAt_idx" ON "ItemLedger"("playerId", "createdAt");
