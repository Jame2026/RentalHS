-- Original schema, before the introduction of Prisma Migrate.
CREATE TABLE "Rental" (
    "id" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "tenant" TEXT NOT NULL,
    "rent" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Rental_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Rental_unit_key" ON "Rental"("unit");