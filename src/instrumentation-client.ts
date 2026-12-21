import { initBotId } from "botid/client/core";
import "@/lib/rollbar-client";

// Every server action posts to the page it was submitted from, so every POST
// carries the BotID challenge; src/server/guard.ts decides which ones check it.
initBotId({ protect: [{ path: "/*", method: "POST" }] });
