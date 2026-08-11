import { createFsDrain } from "evlog/fs";

export default defineNitroPlugin((nitroApp) => {
  if (!import.meta.dev) return;

  const drain = createFsDrain();
  nitroApp.hooks.hook("evlog:drain", drain);
});
