-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Building" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "plotId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    CONSTRAINT "Building_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- Phase 11A-1: the v1.0 building of each type moves onto plot #1 of its type (Barracks: the Spear
-- Barracks plot). Extra plots are filled by the server (syncCityLayout, City.layoutVersion = 0).
INSERT INTO "new_Building" ("cityId", "id", "key", "level", "plotId")
SELECT "cityId", "id", "key", "level",
  CASE "key"
    WHEN 'hq' THEN 'hq'
    WHEN 'warehouse' THEN 'warehouse'
    WHEN 'field_hospital' THEN 'field_hospital'
    WHEN 'barracks' THEN 'spear_barracks'
    ELSE "key" || '_1'
  END
FROM "Building";
DROP TABLE "Building";
ALTER TABLE "new_Building" RENAME TO "Building";
CREATE UNIQUE INDEX "Building_cityId_plotId_key" ON "Building"("cityId", "plotId");
CREATE TABLE "new_BuildingUpgrade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "buildingId" TEXT NOT NULL,
    "toLevel" INTEGER NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "paidFood" INTEGER NOT NULL,
    "paidObsidian" INTEGER NOT NULL,
    "paidSulfur" INTEGER NOT NULL,
    "paidGeothermal" INTEGER NOT NULL,
    CONSTRAINT "BuildingUpgrade_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BuildingUpgrade_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- The running upgrade points at the building instance of its type (plot #1).
INSERT INTO "new_BuildingUpgrade" ("cityId", "buildingId", "endsAt", "id", "paidFood", "paidGeothermal", "paidObsidian", "paidSulfur", "startsAt", "toLevel")
SELECT u."cityId", b."id", u."endsAt", u."id", u."paidFood", u."paidGeothermal", u."paidObsidian", u."paidSulfur", u."startsAt", u."toLevel"
FROM "BuildingUpgrade" u JOIN "Building" b ON b."cityId" = u."cityId" AND b."key" = u."buildingKey";
DROP TABLE "BuildingUpgrade";
ALTER TABLE "new_BuildingUpgrade" RENAME TO "BuildingUpgrade";
CREATE UNIQUE INDEX "BuildingUpgrade_cityId_key" ON "BuildingUpgrade"("cityId");
CREATE INDEX "BuildingUpgrade_endsAt_idx" ON "BuildingUpgrade"("endsAt");
-- Empty plots have no row: drop unbuilt (level 0) buildings that are not being constructed.
DELETE FROM "Building" WHERE "level" = 0 AND "id" NOT IN (SELECT "buildingId" FROM "BuildingUpgrade");
CREATE TABLE "new_City" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "x" INTEGER,
    "y" INTEGER,
    "zone" TEXT NOT NULL,
    "shieldUntil" DATETIME,
    "layoutVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "City_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_City" ("createdAt", "id", "playerId", "shieldUntil", "x", "y", "zone") SELECT "createdAt", "id", "playerId", "shieldUntil", "x", "y", "zone" FROM "City";
DROP TABLE "City";
ALTER TABLE "new_City" RENAME TO "City";
CREATE UNIQUE INDEX "City_playerId_key" ON "City"("playerId");
CREATE UNIQUE INDEX "City_x_y_key" ON "City"("x", "y");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

