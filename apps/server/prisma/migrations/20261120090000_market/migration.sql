-- Phase 11D: Ember Market ledger and the continuous game clock. Existing rows are not touched.
-- CreateTable
CREATE TABLE "MarketTrade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cityId" TEXT NOT NULL,
    "gameDay" INTEGER NOT NULL,
    "fromResource" TEXT NOT NULL,
    "toResource" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "received" INTEGER NOT NULL,
    "value" REAL NOT NULL,
    "feeValue" REAL NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MarketTrade_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GameClock" (
    "id" INTEGER NOT NULL PRIMARY KEY,
    "realAnchor" DATETIME NOT NULL,
    "gameAnchor" DATETIME NOT NULL,
    "timeScale" REAL NOT NULL
);

-- CreateIndex
CREATE INDEX "MarketTrade_cityId_gameDay_idx" ON "MarketTrade"("cityId", "gameDay");

-- CreateIndex
CREATE UNIQUE INDEX "MarketTrade_cityId_idempotencyKey_key" ON "MarketTrade"("cityId", "idempotencyKey");
