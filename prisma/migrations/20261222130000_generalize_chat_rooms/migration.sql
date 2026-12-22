-- Generalize private chat rooms to any two academy users.
ALTER TABLE "ChatRoom"
ADD COLUMN "participant1Id" INTEGER,
ADD COLUMN "participant2Id" INTEGER;

UPDATE "ChatRoom"
SET
  "participant1Id" = LEAST("tutorUserId", "studentUserId"),
  "participant2Id" = GREATEST("tutorUserId", "studentUserId");

ALTER TABLE "ChatRoom"
ALTER COLUMN "participant1Id" SET NOT NULL,
ALTER COLUMN "participant2Id" SET NOT NULL;

DROP INDEX "ChatRoom_tutorUserId_studentUserId_idx";
DROP INDEX "ChatRoom_tutorUserId_studentUserId_key";
ALTER TABLE "ChatRoom" DROP CONSTRAINT "ChatRoom_tutorUserId_fkey";
ALTER TABLE "ChatRoom" DROP CONSTRAINT "ChatRoom_studentUserId_fkey";
ALTER TABLE "ChatRoom" DROP COLUMN "tutorUserId";
ALTER TABLE "ChatRoom" DROP COLUMN "studentUserId";

CREATE INDEX "ChatRoom_participant1Id_idx" ON "ChatRoom"("participant1Id");
CREATE INDEX "ChatRoom_participant2Id_idx" ON "ChatRoom"("participant2Id");
CREATE UNIQUE INDEX "ChatRoom_participant1Id_participant2Id_key" ON "ChatRoom"("participant1Id", "participant2Id");

ALTER TABLE "ChatRoom"
ADD CONSTRAINT "ChatRoom_participant1Id_fkey" FOREIGN KEY ("participant1Id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatRoom"
ADD CONSTRAINT "ChatRoom_participant2Id_fkey" FOREIGN KEY ("participant2Id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Allow group chat rooms that are not backed by a teaching Group.
ALTER TABLE "GroupChatRoom"
ALTER COLUMN "groupId" DROP NOT NULL,
ADD COLUMN "title" TEXT;
