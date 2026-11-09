/*
  Warnings:

  - You are about to drop the `ServerMeta` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ServerMeta";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "Player" (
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
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "City" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "x" INTEGER,
    "y" INTEGER,
    "zone" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "City_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Resources" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "food" INTEGER NOT NULL,
    "obsidian" INTEGER NOT NULL,
    "sulfur" INTEGER NOT NULL,
    "geothermal" INTEGER NOT NULL,
    "lastUpdatedAt" DATETIME NOT NULL,
    CONSTRAINT "Resources_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Player_usernameKey_key" ON "Player"("usernameKey");

-- CreateIndex
CREATE UNIQUE INDEX "City_playerId_key" ON "City"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "Resources_cityId_key" ON "Resources"("cityId");
