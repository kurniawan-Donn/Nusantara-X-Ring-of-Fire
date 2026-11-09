-- CreateTable
CREATE TABLE "Troops" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "unitType" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "wounded" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Troops_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TrainingQueue" (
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
    CONSTRAINT "TrainingQueue_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "HealingQueue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "paidFood" INTEGER NOT NULL,
    "paidObsidian" INTEGER NOT NULL,
    "paidSulfur" INTEGER NOT NULL,
    "paidGeothermal" INTEGER NOT NULL,
    CONSTRAINT "HealingQueue_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "HealingQueueItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "healingQueueId" TEXT NOT NULL,
    "unitType" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "count" INTEGER NOT NULL,
    CONSTRAINT "HealingQueueItem_healingQueueId_fkey" FOREIGN KEY ("healingQueueId") REFERENCES "HealingQueue" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Troops_cityId_unitType_tier_key" ON "Troops"("cityId", "unitType", "tier");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingQueue_cityId_key" ON "TrainingQueue"("cityId");

-- CreateIndex
CREATE INDEX "TrainingQueue_endsAt_idx" ON "TrainingQueue"("endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "HealingQueue_cityId_key" ON "HealingQueue"("cityId");

-- CreateIndex
CREATE INDEX "HealingQueue_endsAt_idx" ON "HealingQueue"("endsAt");

