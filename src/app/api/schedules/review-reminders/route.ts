import { handleSchedule } from "@vercel/schedules";
import { remindClosingWindows } from "@/server/notify";

/**
 * Hourly (the "review-reminders" schedule in vercel.json): email the donors
 * of every stage whose review window closes within the next 12 hours, once
 * per stage. The schedule trigger makes this function private; only Vercel's
 * scheduler can call it.
 */
export const POST = handleSchedule(async (metadata) => {
  const stages = await remindClosingWindows();
  console.info(`${metadata.name} ${metadata.executionId}: reminded donors of ${stages} stage(s)`);
});
