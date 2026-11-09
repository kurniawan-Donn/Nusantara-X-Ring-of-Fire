
-- CreateTable
CREATE TABLE "Building" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    CONSTRAINT "Building_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BuildingUpgrade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "buildingKey" TEXT NOT NULL,
    "toLevel" INTEGER NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "paidFood" INTEGER NOT NULL,
    "paidObsidian" INTEGER NOT NULL,
    "paidSulfur" INTEGER NOT NULL,
    "paidGeothermal" INTEGER NOT NULL,
    CONSTRAINT "BuildingUpgrade_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Resources" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "food" REAL NOT NULL,
    "obsidian" REAL NOT NULL,
    "sulfur" REAL NOT NULL,
    "geothermal" REAL NOT NULL,
    "lastUpdatedAt" DATETIME NOT NULL,
    CONSTRAINT "Resources_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Resources" ("cityId", "food", "geothermal", "id", "lastUpdatedAt", "obsidian", "sulfur") SELECT "cityId", "food", "geothermal", "id", "lastUpdatedAt", "obsidian", "sulfur" FROM "Resources";
DROP TABLE "Resources";
ALTER TABLE "new_Resources" RENAME TO "Resources";
CREATE UNIQUE INDEX "Resources_cityId_key" ON "Resources"("cityId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Building_cityId_key_key" ON "Building"("cityId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "BuildingUpgrade_cityId_key" ON "BuildingUpgrade"("cityId");

-- CreateIndex
CREATE INDEX "BuildingUpgrade_endsAt_idx" ON "BuildingUpgrade"("endsAt");


-- Backfill: give cities created before Phase 2 the starting buildings.
-- One-time data copy of startingBuildingLevels() in packages/shared/src/config/buildings.ts.
INSERT INTO "Building" ("id", "cityId", "key", "level")
SELECT lower(hex(randomblob(12))), c."id", b."key", b."level"
FROM "City" c
CROSS JOIN (
  SELECT 'hq' AS "key", 1 AS "level"
  UNION ALL SELECT 'ash_farm', 1
  UNION ALL SELECT 'obsidian_mine', 1
  UNION ALL SELECT 'sulfur_refinery', 0
  UNION ALL SELECT 'geothermal_well', 0
  UNION ALL SELECT 'warehouse', 1
  UNION ALL SELECT 'barracks', 0
  UNION ALL SELECT 'field_hospital', 0
) b;
