-- CreateTable
CREATE TABLE "ReservaBienalNacional" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "bienal" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "horaInicio" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReservaBienalNacional_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReservaBienalNacional_authorId_bienal_dia_horaInicio_key" ON "ReservaBienalNacional"("authorId", "bienal", "dia", "horaInicio");

-- CreateIndex
CREATE INDEX "ReservaBienalNacional_bienal_dia_horaInicio_idx" ON "ReservaBienalNacional"("bienal", "dia", "horaInicio");

-- AddForeignKey
ALTER TABLE "ReservaBienalNacional" ADD CONSTRAINT "ReservaBienalNacional_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Author"("id") ON DELETE CASCADE ON UPDATE CASCADE;
