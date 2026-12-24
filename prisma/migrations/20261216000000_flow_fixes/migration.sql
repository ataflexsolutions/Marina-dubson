-- Booking: case information + reporter acceptance
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "internalNotes" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "caseName" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "participantNames" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "keyTerms" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "exhibitNotes" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "reporterAcceptedAt" TIMESTAMP(3);

-- Jobs already past the reporter step must not ask the reporter to accept again
UPDATE "Booking" SET "reporterAcceptedAt" = "updatedAt"
WHERE "reporterId" IS NOT NULL
  AND "reporterAcceptedAt" IS NULL
  AND "bookingStatus" IN ('ACCEPTED', 'CONFIRMED', 'COMPLETED');

-- Message: client <-> reporter thread per booking
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "bookingId" TEXT;
CREATE INDEX IF NOT EXISTS "Message_bookingId_idx" ON "Message"("bookingId");
ALTER TABLE "Message" DROP CONSTRAINT IF EXISTS "Message_bookingId_fkey";
ALTER TABLE "Message" ADD CONSTRAINT "Message_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ContactInquiry: link to the booking it was converted into
ALTER TABLE "ContactInquiry" ADD COLUMN IF NOT EXISTS "bookingId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "ContactInquiry_bookingId_key" ON "ContactInquiry"("bookingId");
ALTER TABLE "ContactInquiry" DROP CONSTRAINT IF EXISTS "ContactInquiry_bookingId_fkey";
ALTER TABLE "ContactInquiry" ADD CONSTRAINT "ContactInquiry_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
