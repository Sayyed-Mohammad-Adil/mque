import fs from "fs";
import path from "path";
import { MessagePayload } from "./types.js";
import { getLogFilePath } from "./logFile.js";
import { Settings } from "./settings.js";

export class FileManager {
  appendMessage(msg: MessagePayload) {
    const file = getLogFilePath(msg.event);
    const dir = path.dirname(file);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(file, JSON.stringify(msg) + "\n", { flag: "a+" });
  }

loadPendingMessages(topic?: string): MessagePayload[] {
  const logDir = Settings.logDir;
  if (!fs.existsSync(logDir)) return [];
  const topics = topic ? [topic] : fs.readdirSync(logDir);
  const pending: MessagePayload[] = [];

  topics.forEach(t => {
    const dir = path.join(logDir, t);
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir).sort().forEach(file => {
      const fullPath = path.join(dir, file);
      fs.readFileSync(fullPath, "utf-8").split("\n").filter(Boolean).forEach(line => {
        const msg: MessagePayload = JSON.parse(line);
        // Only push messages that are not ACKed yet
        if (!msg.ack && msg.retryCount === 0) pending.push(msg);
      });
    });
  });

  return pending.sort((a, b) => a.timestamp - b.timestamp);
}


  cleanOldFiles(topic?: string) {
    const logDir = Settings.logDir;
    if (!fs.existsSync(logDir)) return;
    const topics = topic ? [topic] : fs.readdirSync(logDir);
    const now = Date.now();

    topics.forEach(t => {
      const dir = path.join(logDir, t);
      if (!fs.existsSync(dir)) return;
      const retentionMs = Settings.topicRetention[t] ?? 7 * 24 * 60 * 60 * 1000;
      fs.readdirSync(dir).forEach(file => {
        const filePath = path.join(dir, file);
        const stats = fs.statSync(filePath);
        if (now - stats.mtimeMs > retentionMs) fs.unlinkSync(filePath);
      });
    });
  }

  readMessages(topic: string, fromTimestamp = 0): MessagePayload[] {
    const dir = path.join(Settings.logDir, topic);
    if (!fs.existsSync(dir)) return [];
    const messages: MessagePayload[] = [];
    fs.readdirSync(dir).sort().forEach(file => {
      const fullPath = path.join(dir, file);
      fs.readFileSync(fullPath, "utf-8").split("\n").filter(Boolean).forEach(line => {
        const msg: MessagePayload = JSON.parse(line);
        if (msg.timestamp >= fromTimestamp) messages.push(msg);
      });
    });
    return messages;
  }

  markMessageAcked(messageId: string) {
  const logDir = Settings.logDir;
  for (const topic of fs.readdirSync(logDir)) {
    const topicDir = path.join(logDir, topic);
    for (const file of fs.readdirSync(topicDir)) {
      const fullPath = path.join(topicDir, file);
      let updated = false;
      const lines = fs.readFileSync(fullPath, "utf-8").split("\n").filter(Boolean).map(line => {
        const msg = JSON.parse(line);
        if (msg.id === messageId) {
          msg.ack = true; // mark acked
          updated = true;
        }
        return JSON.stringify(msg);
      });
      if (updated) fs.writeFileSync(fullPath, lines.join("\n") + "\n");
    }
  }
}

}
