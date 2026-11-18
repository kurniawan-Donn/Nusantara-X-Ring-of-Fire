-- Phase 11C-2: "Atur otomatis" choice per city and "Atur ulang otomatis". Existing cities: scarcest, reserve 0, off.
-- AlterTable
ALTER TABLE "City" ADD COLUMN "autoAssignPriority" TEXT NOT NULL DEFAULT 'scarcest';
ALTER TABLE "City" ADD COLUMN "autoAssignReserve" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "City" ADD COLUMN "autoReassign" BOOLEAN NOT NULL DEFAULT false;
