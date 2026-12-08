-- AlterTable
ALTER TABLE "Card" ADD COLUMN     "priceEur" DOUBLE PRECISION,
ADD COLUMN     "priceUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "priceUsd" DOUBLE PRECISION,
ADD COLUMN     "priceVariant" TEXT;
