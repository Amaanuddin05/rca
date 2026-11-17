-- Existing files get their upload time as the last update.
ALTER TABLE "Attachment" ADD COLUMN "updatedAt" TIMESTAMPTZ(6);
UPDATE "Attachment" SET "updatedAt" = "createdAt";
ALTER TABLE "Attachment" ALTER COLUMN "updatedAt" SET NOT NULL;
