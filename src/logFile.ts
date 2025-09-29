import path from "path";
import { Settings } from "./settings.js";

export function getLogFilePath(topic: string, date = new Date()): string {
  const safeTopic = topic.replace(/[^a-zA-Z0-9_-]/g, "_");
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");

  const dir = path.join(Settings.logDir, safeTopic);
  const filename = `${yyyy}-${mm}-${dd}-${hh}.log`;
  return path.join(dir, filename);
}
