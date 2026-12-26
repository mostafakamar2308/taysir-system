import { recordStudentStatusChangeHistory } from "@/lib/history";
import { StudentStatus } from "@/types/student";
import { Prisma } from "@/generated/prisma/client";
import { assertStudentCapacity } from "@/lib/entitlements";

type DbClient = Prisma.TransactionClient;

// Ensure a student is marked as subscribed once they have an active
// subscription. No-op when the student is already subscribed. Returns true
// when the status actually changed. Must run inside a transaction so the
// capacity check and status transition are atomic.
export async function markStudentSubscribed(
  client: DbClient,
  studentId: number,
  recordedBy: number,
  academyId: number,
) {
  const student = await client.student.findUnique({
    where: { id: studentId },
    select: { status: true, academyId: true },
  });
  if (!student || student.academyId !== academyId) {
    throw new Error("student_not_in_academy");
  }
  if (student.status === StudentStatus.subscribed) return false;

  if (
    student.status !== StudentStatus.trial &&
    student.status !== StudentStatus.subscribed
  ) {
    await assertStudentCapacity(client, academyId, 1);
  }

  await client.student.update({
    where: { id: studentId },
    data: { status: StudentStatus.subscribed },
  });

  await recordStudentStatusChangeHistory(
    studentId,
    student.status,
    StudentStatus.subscribed,
    recordedBy,
    academyId,
    client,
  );

  return true;
}
