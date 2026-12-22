/**
 * Push the current webhook event subscription to existing Evolution instances.
 *
 * Instance creation only configures newly created instances, so run this once
 * after deploying changes to the webhook event list:
 *
 *   pnpm sync:whatsapp-webhooks
 */
import "dotenv/config";
import db from "@/lib/prisma";
import { decrypt } from "@/lib/encryption";
import { setEvolutionWebhook } from "@/lib/evolution-api";
import { WHATSAPP_WEBHOOK_EVENTS } from "@/lib/whatsapp-webhook";

async function main() {
  const academies = await db.academy.findMany({
    where: {
      whatsappInstanceName: { not: null },
      whatsappInstanceToken: { not: null },
    },
    select: {
      id: true,
      name: true,
      whatsappInstanceName: true,
      whatsappInstanceToken: true,
      whatsappWebhookUrl: true,
    },
  });

  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const academy of academies) {
    const webhookUrl =
      academy.whatsappWebhookUrl ||
      (process.env.NEXT_PUBLIC_APP_URL
        ? `${process.env.NEXT_PUBLIC_APP_URL}/api/whatsapp/webhook/${academy.id}`
        : null);

    if (
      !webhookUrl ||
      !academy.whatsappInstanceName ||
      !academy.whatsappInstanceToken
    ) {
      skipped++;
      console.warn(
        `- Skipping academy #${academy.id} (${academy.name}): missing webhook URL or instance credentials`,
      );
      continue;
    }

    try {
      const token = decrypt(academy.whatsappInstanceToken);
      await setEvolutionWebhook(academy.whatsappInstanceName, token, {
        enabled: true,
        url: webhookUrl,
        byEvents: false,
        base64: false,
        events: [...WHATSAPP_WEBHOOK_EVENTS],
      });

      if (academy.whatsappWebhookUrl !== webhookUrl) {
        await db.academy.update({
          where: { id: academy.id },
          data: { whatsappWebhookUrl: webhookUrl },
        });
      }

      updated++;
      console.log(
        `✓ Academy #${academy.id} (${academy.name}) — ${academy.whatsappInstanceName}`,
      );
    } catch (error) {
      failed++;
      console.error(
        `✗ Academy #${academy.id} (${academy.name}) — ${academy.whatsappInstanceName}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  console.log(
    `\nWebhook sync complete: ${updated} updated, ${skipped} skipped, ${failed} failed.`,
  );
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("Webhook sync failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
