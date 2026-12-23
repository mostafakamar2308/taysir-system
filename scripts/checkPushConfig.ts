import "dotenv/config";
import { getVapidConfig } from "../lib/push-config";

const { config, error } = getVapidConfig();

if (!config) {
  console.error(`Push configuration is invalid: ${error}`);
  process.exit(1);
}

console.log("Push configuration is valid.");
console.log(`VAPID subject: ${config.subject}`);
console.log(`VAPID public key: ${config.publicKey}`);
