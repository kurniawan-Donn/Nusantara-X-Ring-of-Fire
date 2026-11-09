-- CreateTable
CREATE TABLE "ResourceNode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "zone" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "maxAmount" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Fortress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "zone" TEXT NOT NULL,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "ownerAllianceId" TEXT
);

-- CreateTable
CREATE TABLE "PlayerFog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "bits" BLOB NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PlayerFog_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorldMeta" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "ResourceNode_x_y_key" ON "ResourceNode"("x", "y");

-- CreateIndex
CREATE UNIQUE INDEX "Fortress_zone_key" ON "Fortress"("zone");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerFog_playerId_key" ON "PlayerFog"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "City_x_y_key" ON "City"("x", "y");

