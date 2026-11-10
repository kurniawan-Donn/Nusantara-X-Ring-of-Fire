-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AllianceMember" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "allianceId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "joinedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "chatReadAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AllianceMember_allianceId_fkey" FOREIGN KEY ("allianceId") REFERENCES "Alliance" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AllianceMember_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AllianceMember" ("allianceId", "id", "joinedAt", "playerId", "role") SELECT "allianceId", "id", "joinedAt", "playerId", "role" FROM "AllianceMember";
DROP TABLE "AllianceMember";
ALTER TABLE "new_AllianceMember" RENAME TO "AllianceMember";
CREATE UNIQUE INDEX "AllianceMember_playerId_key" ON "AllianceMember"("playerId");
CREATE INDEX "AllianceMember_allianceId_idx" ON "AllianceMember"("allianceId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
