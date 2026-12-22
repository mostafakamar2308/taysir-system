-- CreateIndex
CREATE INDEX "Expense_academyId_date_idx" ON "Expense"("academyId", "date" DESC);

-- CreateIndex
CREATE INDEX "Expense_academyId_status_date_idx" ON "Expense"("academyId", "status", "date");

-- CreateIndex
CREATE INDEX "Expense_academyId_costCenterId_date_idx" ON "Expense"("academyId", "costCenterId", "date");

-- CreateIndex
CREATE INDEX "Group_academyId_active_idx" ON "Group"("academyId", "active");

-- CreateIndex
CREATE INDEX "Group_academyId_title_idx" ON "Group"("academyId", "title");

-- CreateIndex
CREATE INDEX "GroupStudent_active_idx" ON "GroupStudent"("active");

-- CreateIndex
CREATE INDEX "GroupStudent_groupId_active_idx" ON "GroupStudent"("groupId", "active");

-- CreateIndex
CREATE INDEX "GroupStudent_studentId_active_idx" ON "GroupStudent"("studentId", "active");

-- CreateIndex
CREATE INDEX "GroupStudent_studentId_active_groupId_idx" ON "GroupStudent"("studentId", "active", "groupId");

-- CreateIndex
CREATE INDEX "RecurringSchedule_academyId_active_idx" ON "RecurringSchedule"("academyId", "active");

-- CreateIndex
CREATE INDEX "RecurringSchedule_academyId_active_endDate_idx" ON "RecurringSchedule"("academyId", "active", "endDate");

-- CreateIndex
CREATE INDEX "Revenue_academyId_dueDate_idx" ON "Revenue"("academyId", "dueDate" DESC);

-- CreateIndex
CREATE INDEX "Revenue_academyId_status_dueDate_idx" ON "Revenue"("academyId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "Revenue_academyId_studentId_dueDate_idx" ON "Revenue"("academyId", "studentId", "dueDate");

-- CreateIndex
CREATE INDEX "Session_academyId_startTime_idx" ON "Session"("academyId", "startTime");

-- CreateIndex
CREATE INDEX "Session_academyId_tutorId_startTime_idx" ON "Session"("academyId", "tutorId", "startTime");

-- CreateIndex
CREATE INDEX "Session_academyId_groupId_startTime_idx" ON "Session"("academyId", "groupId", "startTime");

-- CreateIndex
CREATE INDEX "Session_academyId_cancelledBy_startTime_idx" ON "Session"("academyId", "cancelledBy", "startTime");

-- CreateIndex
CREATE INDEX "SessionParticipant_studentId_sessionId_idx" ON "SessionParticipant"("studentId", "sessionId");

-- CreateIndex
CREATE INDEX "Student_academyId_status_idx" ON "Student"("academyId", "status");

-- CreateIndex
CREATE INDEX "Student_academyId_country_idx" ON "Student"("academyId", "country");

-- CreateIndex
CREATE INDEX "Student_academyId_createdAt_idx" ON "Student"("academyId", "createdAt");

-- CreateIndex
CREATE INDEX "StudentReport_academyId_createdAt_idx" ON "StudentReport"("academyId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "StudentReport_studentId_createdAt_idx" ON "StudentReport"("studentId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "WhatsAppMessage_academyId_sentAt_idx" ON "WhatsAppMessage"("academyId", "sentAt" DESC);

-- CreateIndex
CREATE INDEX "WhatsAppMessage_academyId_status_sentAt_idx" ON "WhatsAppMessage"("academyId", "status", "sentAt");
