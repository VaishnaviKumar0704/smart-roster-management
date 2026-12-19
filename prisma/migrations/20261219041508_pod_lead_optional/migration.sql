-- DropForeignKey
ALTER TABLE "Pod" DROP CONSTRAINT "Pod_leadId_fkey";

-- AlterTable
ALTER TABLE "Pod" ALTER COLUMN "leadId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Pod" ADD CONSTRAINT "Pod_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
