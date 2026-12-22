-- Speed up Evolution message status webhook lookups by academy + message ID.
CREATE INDEX "WhatsAppMessage_academyId_messageId_idx" ON "WhatsAppMessage"("academyId", "messageId");
