import nodemailer from "nodemailer";
import db from "@/lib/prisma";
import dayjs from "@/lib/dayjs";
import { APP_TIMEZONE } from "@/lib/dates";

export interface TrialReminderResult {
  sent: number;
  skipped: number;
  failed: number;
}

type ReminderAcademy = {
  id: number;
  name: string;
  trialEndsAt: Date;
  admin: { user: { name: string | null; email: string | null } } | null;
};

type SendReminder = (input: {
  academy: ReminderAcademy;
  recipient: string;
  subject: string;
  text: string;
}) => Promise<void>;

async function sendViaGmail(input: {
  recipient: string;
  subject: string;
  text: string;
}): Promise<void> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    throw new Error("GMAIL_USER/GMAIL_APP_PASSWORD are not configured");
  }
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
  await transporter.sendMail({
    from: user,
    to: input.recipient,
    subject: input.subject,
    text: input.text,
  });
}

/**
 * Sends one reminder per active trial ending within the next 48 hours.
 * `trialReminderDay` stores the Cairo calendar day of the last successful send
 * and is claimed atomically before sending; a failed send releases the claim.
 */
export async function sendTrialReminders(
  now: Date = new Date(),
  send: SendReminder = (input) =>
    sendViaGmail({
      recipient: input.recipient,
      subject: input.subject,
      text: input.text,
    }),
): Promise<TrialReminderResult> {
  const result: TrialReminderResult = { sent: 0, skipped: 0, failed: 0 };
  const horizon = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const cairoDay = dayjs(now).tz(APP_TIMEZONE).format("YYYY-MM-DD");
  const recipient =
    process.env.ADMIN_EMAIL ||
    process.env.GMAIL_USER ||
    "mostafakamar.dev@gmail.com";

  const academies = await db.academy.findMany({
    where: {
      isTrial: true,
      trialEndsAt: { gte: now, lte: horizon },
    },
    select: {
      id: true,
      name: true,
      trialReminderDay: true,
      trialEndsAt: true,
      admin: {
        select: {
          user: { select: { name: true, email: true } },
        },
      },
    },
  });

  for (const academy of academies) {
    if (academy.trialReminderDay === cairoDay) {
      result.skipped += 1;
      continue;
    }

    const claim = await db.academy.updateMany({
      where: {
        id: academy.id,
        isTrial: true,
        OR: [
          { trialReminderDay: null },
          { trialReminderDay: { not: cairoDay } },
        ],
      },
      data: { trialReminderDay: cairoDay },
    });
    if (claim.count === 0) {
      result.skipped += 1;
      continue;
    }

    const endsAt = academy.trialEndsAt!
      ? dayjs(academy.trialEndsAt).tz(APP_TIMEZONE)
      : null;
    const endsAtText = endsAt ? endsAt.format("YYYY-MM-DD HH:mm") : "—";
    const adminName = academy.admin?.user.name || "—";
    const adminEmail = academy.admin?.user.email || "—";
    const subject = `تنبيه انتهاء الفترة التجريبية: ${academy.name}`;
    const text = [
      `الأكاديمية: ${academy.name} (ID: ${academy.id})`,
      `المدير: ${adminName} <${adminEmail}>`,
      `تنتهي الفترة التجريبية في: ${endsAtText} (${APP_TIMEZONE})`,
      "يرجى التواصل مع الأكاديمية لتفعيل الاشتراك قبل انتهاء الفترة التجريبية.",
      "",
      "SuperAdmin-assisted trial reminder: this trial ends within 48 hours.",
    ].join("\n");

    try {
      await send({
        academy: {
          id: academy.id,
          name: academy.name,
          trialEndsAt: academy.trialEndsAt!,
          admin: academy.admin,
        },
        recipient,
        subject,
        text,
      });
      result.sent += 1;
    } catch (error) {
      result.failed += 1;
      await db.academy
        .updateMany({
          where: { id: academy.id, trialReminderDay: cairoDay },
          data: { trialReminderDay: null },
        })
        .catch(() => undefined);
      console.error(
        `[TrialReminders] failed to send reminder for academy ${academy.id}:`,
        error,
      );
    }
  }

  return result;
}
