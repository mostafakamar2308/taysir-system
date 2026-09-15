import "dotenv/config";
import db from "@/lib/prisma";
import { academyCounts, resetAcademy } from "@/lib/resetAcademy";

// ============================================================================
// resetAcademy — wipe one academy back to a fresh, blank state.
//
// Keeps: the Academy row, its Admin, and a single active supervisor.
// Deletes: every other piece of data owned by the academy.
//
// Usage:
//   pnpm tsx scripts/resetAcademy.ts --dry-run                 # count only, no changes
//   BACKUP_CONFIRM=1 pnpm tsx scripts/resetAcademy.ts --confirm
//
// Options:
//   --academy-id N | -a N     Academy to reset (env ACADEMY_ID also works)
//   --keep-supervisor N       Explicit supervisor to keep (default: first active)
//
// Safety: --confirm refuses to run unless BACKUP_CONFIRM=1, which the operator
// sets only AFTER taking a fresh backup (see scripts/restore-backup.sh).
// ============================================================================

const tableLabels: Record<string, string> = {
  groupChatMessage: "group chat messages",
  groupChatMember: "group chat members",
  groupChatRoom: "group chat rooms",
  chatMessage: "private chat messages",
  chatRoom: "private chat rooms",
  homeworkSolution: "homework solutions",
  sessionReport: "session reports",
  assignment: "assignments",
  timeExtensionRequest: "time extension requests",
  tutorAttendance: "tutor attendance",
  sessionParticipant: "session participants",
  session: "sessions",
  recurringSchedule: "recurring schedules",
  subscription: "subscriptions",
  groupStudent: "group memberships",
  group: "groups",
  plan: "plans",
  revenue: "revenues",
  expense: "expenses",
  studentReport: "student reports",
  note: "notes",
  history: "history events",
  tutorAvailability: "tutor availabilities",
  studentAvailability: "student availabilities",
  featureUsage: "feature usage rows",
  whatsAppMessage: "whatsapp messages",
  academyCurrencyRate: "academy currency rates",
  student: "students",
  tutor: "tutors",
  supervisor: "supervisors (beyond the one kept)",
  pushSubscription: "push subscriptions",
  user: "user accounts",
};

function prettyTarget() {
  const url = process.env.DATABASE_URL;
  if (!url) return "(DATABASE_URL not set)";
  try {
    const u = new URL(url);
    return `postgres://${u.host}${u.pathname}`;
  } catch {
    return "(unparseable DATABASE_URL)";
  }
}

function printSummary(summary: Awaited<ReturnType<typeof academyCounts>>) {
  console.log("");
  console.log(`Academy #${summary.academyId} — "${summary.academyName}"`);
  console.log(`  Admin exists:            ${summary.adminExists ? "yes" : "no"}`);
  console.log(
    `  Supervisor to keep:       ${
      summary.keptSupervisor ? `#${summary.keptSupervisor.id} (user ${summary.keptSupervisor.userId})` : "none"
    }`,
  );
  console.log("");
  console.log("  Profiles in scope:");
  console.log(`    supervisors: ${summary.supervisors}`);
  console.log(`    tutors:      ${summary.tutors}`);
  console.log(`    students:    ${summary.students}`);
  console.log(`    users to delete: ${summary.usersToDelete}`);
  console.log("");
  console.log("  Rows that WILL be deleted:");
  for (const [key, count] of Object.entries(summary.tables)) {
    if (count > 0) console.log(`    ${(tableLabels[key] ?? key).padEnd(26)} ${count}`);
  }
  const total = Object.values(summary.tables).reduce((a, b) => a + b, 0);
  if (total === 0) console.log("    (nothing — academy is already empty)");
  console.log(`    ${"TOTAL".padEnd(26)} ${total}`);
}

function printReport(report: Awaited<ReturnType<typeof resetAcademy>>) {
  console.log("");
  console.log(`✓ Academy #${report.academyId} — "${report.academyName}" reset.`);
  console.log(`  Kept admin:              #${report.admin.id} (user ${report.admin.userId})`);
  console.log(
    `  Kept supervisor:         ${
      report.keptSupervisor
        ? `#${report.keptSupervisor.id} (user ${report.keptSupervisor.userId})`
        : "none"
    }`,
  );
  console.log("");
  console.log("  Deleted:");
  for (const [key, count] of Object.entries(report.deleted)) {
    if (count > 0) console.log(`    ${(tableLabels[key] ?? key).padEnd(26)} ${count}`);
  }
  const total = Object.values(report.deleted).reduce((a, b) => a + b, 0);
  console.log(`    ${"TOTAL".padEnd(26)} ${total}`);
  console.log("");
  console.log("  Re-seeded: AcademySettings (defaults) + currency rate (1.0).");
}

function usage() {
  console.error("Usage: pnpm tsx scripts/resetAcademy.ts <--dry-run | --confirm> [--academy-id N] [--keep-supervisor N]");
  console.error("");
  console.error("  --dry-run     Report what would be deleted (no changes).");
  console.error("  --confirm     Perform the reset (requires BACKUP_CONFIRM=1).");
  console.error("  --academy-id  Academy to reset (env ACADEMY_ID also works).");
  console.error("  --keep-supervisor  Supervisor id to keep (default: first active).");
}

async function main() {
  const argv = process.argv.slice(2);
  const args: {
    academyId?: number;
    dryRun: boolean;
    confirm: boolean;
    keepSupervisorId?: number;
  } = { dryRun: false, confirm: false };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--confirm") args.confirm = true;
    else if (a === "--academy-id" || a === "-a")
      args.academyId = Number(argv[++i]);
    else if (a === "--keep-supervisor") args.keepSupervisorId = Number(argv[++i]);
    else {
      console.error(`Unknown argument: ${a}\n`);
      usage();
      process.exit(1);
    }
  }

  if (args.academyId === undefined && process.env.ACADEMY_ID) {
    args.academyId = Number(process.env.ACADEMY_ID);
  }
  if (!args.academyId || !Number.isInteger(args.academyId) || args.academyId <= 0) {
    console.error("Provide a valid positive --academy-id (or ACADEMY_ID env).\n");
    usage();
    process.exit(1);
  }
  if (args.dryRun && args.confirm) {
    console.error("Pick --dry-run OR --confirm, not both.\n");
    process.exit(1);
  }
  if (!args.dryRun && !args.confirm) {
    console.error("Specify --dry-run or --confirm.\n");
    usage();
    process.exit(1);
  }
  if (args.confirm && process.env.BACKUP_CONFIRM !== "1") {
    console.error(
      "Refusing to run without a backup.\n\n" +
        "  Take a fresh backup of the academy_app database first, e.g.\n" +
        "    docker compose -f docker-compose.prod.yml exec postgres \\\n" +
        "      pg_dump -U academy_user academy_app > academy_app-$(date +%F).sql\n\n" +
        "  Then re-run with BACKUP_CONFIRM=1.",
    );
    process.exit(1);
  }

  const academy = await db.academy.findUnique({ where: { id: args.academyId } });
  if (!academy) {
    console.error(`Academy ${args.academyId} not found.`);
    process.exit(1);
  }

  console.log(`Target database: ${prettyTarget()}`);
  console.log(`Academy #${academy.id} — "${academy.name}" (created ${academy.createdAt.toISOString()})`);
  if (args.confirm)
    console.log("⚠️  CONFIRMED RESET — all academy data below will be permanently deleted.");

  if (args.dryRun) {
    const summary = await academyCounts(args.academyId);
    printSummary(summary);
  } else {
    const report = await resetAcademy(args.academyId, {
      keepSupervisorId: args.keepSupervisorId,
    });
    printReport(report);
  }
}

main()
  .catch((err) => {
    console.error("\n❌ Reset failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });