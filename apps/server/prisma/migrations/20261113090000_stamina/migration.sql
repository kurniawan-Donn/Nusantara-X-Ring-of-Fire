-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Player" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "usernameKey" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "faction" TEXT,
    "language" TEXT NOT NULL DEFAULT 'id',
    "isBot" BOOLEAN NOT NULL DEFAULT false,
    "factionChangeUsed" BOOLEAN NOT NULL DEFAULT false,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "migrationUsed" BOOLEAN NOT NULL DEFAULT false,
    "stamina" REAL NOT NULL DEFAULT 0,
    "staminaUpdatedAt" DATETIME,
    "inventorySeenAt" DATETIME
);
INSERT INTO "new_Player" ("createdAt", "faction", "factionChangeUsed", "id", "inventorySeenAt", "isBot", "language", "migrationUsed", "passwordHash", "tokenVersion", "updatedAt", "username", "usernameKey") SELECT "createdAt", "faction", "factionChangeUsed", "id", "inventorySeenAt", "isBot", "language", "migrationUsed", "passwordHash", "tokenVersion", "updatedAt", "username", "usernameKey" FROM "Player";
DROP TABLE "Player";
ALTER TABLE "new_Player" RENAME TO "Player";
CREATE UNIQUE INDEX "Player_usernameKey_key" ON "Player"("usernameKey");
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
    "staminaCost" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "March_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "March_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_March" ("cargoFood", "cargoGeothermal", "cargoObsidian", "cargoSulfur", "cityId", "createdAt", "endsAt", "eruptionLosses", "eruptionPending", "gatherAmount", "gatherLevel", "gatherMaterial", "gatherMultiplier", "gatherResource", "gatherStartedAt", "id", "kind", "nodeId", "path", "playerId", "pointExpired", "recalled", "revealedIndex", "startsAt", "status", "targetId", "targetKind", "targetPlayerId", "targetX", "targetY", "times", "troops", "wounded") SELECT "cargoFood", "cargoGeothermal", "cargoObsidian", "cargoSulfur", "cityId", "createdAt", "endsAt", "eruptionLosses", "eruptionPending", "gatherAmount", "gatherLevel", "gatherMaterial", "gatherMultiplier", "gatherResource", "gatherStartedAt", "id", "kind", "nodeId", "path", "playerId", "pointExpired", "recalled", "revealedIndex", "startsAt", "status", "targetId", "targetKind", "targetPlayerId", "targetX", "targetY", "times", "troops", "wounded" FROM "March";
DROP TABLE "March";
ALTER TABLE "new_March" RENAME TO "March";
CREATE INDEX "March_endsAt_idx" ON "March"("endsAt");
CREATE INDEX "March_playerId_idx" ON "March"("playerId");
CREATE INDEX "March_nodeId_idx" ON "March"("nodeId");
CREATE INDEX "March_targetPlayerId_idx" ON "March"("targetPlayerId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

