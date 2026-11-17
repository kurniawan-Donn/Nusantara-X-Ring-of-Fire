-- Phase 11C: survivors per city (count + next natural arrival), workers per building instance,
-- time multipliers locked when a queue starts, survivor ledger. Existing rows keep every value.
-- CreateTable
CREATE TABLE "SurvivorLedger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "reference" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SurvivorLedger_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Building" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "plotId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "workers" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Building_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Building" ("cityId", "id", "key", "level", "plotId") SELECT "cityId", "id", "key", "level", "plotId" FROM "Building";
DROP TABLE "Building";
ALTER TABLE "new_Building" RENAME TO "Building";
CREATE UNIQUE INDEX "Building_cityId_plotId_key" ON "Building"("cityId", "plotId");
CREATE TABLE "new_BuildingUpgrade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "slot" INTEGER NOT NULL DEFAULT 1,
    "buildingId" TEXT NOT NULL,
    "toLevel" INTEGER NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "paidFood" INTEGER NOT NULL,
    "paidObsidian" INTEGER NOT NULL,
    "paidSulfur" INTEGER NOT NULL,
    "paidGeothermal" INTEGER NOT NULL,
    "speedupMs" INTEGER NOT NULL DEFAULT 0,
    "buildSpeedMultiplier" REAL NOT NULL DEFAULT 1,
    CONSTRAINT "BuildingUpgrade_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BuildingUpgrade_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_BuildingUpgrade" ("buildingId", "cityId", "endsAt", "id", "paidFood", "paidGeothermal", "paidObsidian", "paidSulfur", "slot", "speedupMs", "startsAt", "toLevel") SELECT "buildingId", "cityId", "endsAt", "id", "paidFood", "paidGeothermal", "paidObsidian", "paidSulfur", "slot", "speedupMs", "startsAt", "toLevel" FROM "BuildingUpgrade";
DROP TABLE "BuildingUpgrade";
ALTER TABLE "new_BuildingUpgrade" RENAME TO "BuildingUpgrade";
CREATE UNIQUE INDEX "BuildingUpgrade_buildingId_key" ON "BuildingUpgrade"("buildingId");
CREATE INDEX "BuildingUpgrade_endsAt_idx" ON "BuildingUpgrade"("endsAt");
CREATE UNIQUE INDEX "BuildingUpgrade_cityId_slot_key" ON "BuildingUpgrade"("cityId", "slot");
CREATE TABLE "new_City" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "x" INTEGER,
    "y" INTEGER,
    "zone" TEXT NOT NULL,
    "shieldUntil" DATETIME,
    "layoutVersion" INTEGER NOT NULL DEFAULT 0,
    "secondQueueUnlocked" BOOLEAN NOT NULL DEFAULT false,
    "survivors" INTEGER NOT NULL DEFAULT 0,
    "survivorsNextAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "City_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_City" ("createdAt", "id", "layoutVersion", "playerId", "secondQueueUnlocked", "shieldUntil", "x", "y", "zone") SELECT "createdAt", "id", "layoutVersion", "playerId", "secondQueueUnlocked", "shieldUntil", "x", "y", "zone" FROM "City";
DROP TABLE "City";
ALTER TABLE "new_City" RENAME TO "City";
CREATE UNIQUE INDEX "City_playerId_key" ON "City"("playerId");
CREATE UNIQUE INDEX "City_x_y_key" ON "City"("x", "y");
CREATE TABLE "new_HealingQueue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "paidFood" INTEGER NOT NULL,
    "paidObsidian" INTEGER NOT NULL,
    "paidSulfur" INTEGER NOT NULL,
    "paidGeothermal" INTEGER NOT NULL,
    "speedupMs" INTEGER NOT NULL DEFAULT 0,
    "timeMultiplier" REAL NOT NULL DEFAULT 1,
    CONSTRAINT "HealingQueue_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_HealingQueue" ("cityId", "endsAt", "id", "paidFood", "paidGeothermal", "paidObsidian", "paidSulfur", "speedupMs", "startsAt") SELECT "cityId", "endsAt", "id", "paidFood", "paidGeothermal", "paidObsidian", "paidSulfur", "speedupMs", "startsAt" FROM "HealingQueue";
DROP TABLE "HealingQueue";
ALTER TABLE "new_HealingQueue" RENAME TO "HealingQueue";
CREATE UNIQUE INDEX "HealingQueue_cityId_key" ON "HealingQueue"("cityId");
CREATE INDEX "HealingQueue_endsAt_idx" ON "HealingQueue"("endsAt");
CREATE TABLE "new_TrainingQueue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "unitType" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "count" INTEGER NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "paidFood" INTEGER NOT NULL,
    "paidObsidian" INTEGER NOT NULL,
    "paidSulfur" INTEGER NOT NULL,
    "paidGeothermal" INTEGER NOT NULL,
    "speedupMs" INTEGER NOT NULL DEFAULT 0,
    "timeMultiplier" REAL NOT NULL DEFAULT 1,
    CONSTRAINT "TrainingQueue_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_TrainingQueue" ("cityId", "count", "endsAt", "id", "paidFood", "paidGeothermal", "paidObsidian", "paidSulfur", "speedupMs", "startsAt", "tier", "unitType") SELECT "cityId", "count", "endsAt", "id", "paidFood", "paidGeothermal", "paidObsidian", "paidSulfur", "speedupMs", "startsAt", "tier", "unitType" FROM "TrainingQueue";
DROP TABLE "TrainingQueue";
ALTER TABLE "new_TrainingQueue" RENAME TO "TrainingQueue";
CREATE UNIQUE INDEX "TrainingQueue_cityId_key" ON "TrainingQueue"("cityId");
CREATE INDEX "TrainingQueue_endsAt_idx" ON "TrainingQueue"("endsAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "SurvivorLedger_cityId_createdAt_idx" ON "SurvivorLedger"("cityId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SurvivorLedger_cityId_idempotencyKey_key" ON "SurvivorLedger"("cityId", "idempotencyKey");

