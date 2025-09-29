import { WebSocketServer, WebSocket } from "ws";
import EventEmitter from "events";
import { v4 as uuidv4 } from "uuid";
import { PublisherOptions, MessagePayload, ReplayRequest } from "./types.js";
import { FileManager } from "./fileManager.js";
import { Settings } from "./settings.js";

export interface MessageFilter {
  event?: string;
  ack?: boolean;
  fromTimestamp?: number;
}

export class Publisher extends EventEmitter {
  private wss: WebSocketServer;
  private subscribers: Map< WebSocket, { busy: boolean; id: string; topics: Set<string> } > = new Map();
  private queue: MessagePayload[] = [];
  private messageLog: MessagePayload[] = [];
  private retryLimit: number;
  private ackTimeout: number;
  private fileManager: FileManager;

  constructor(options: PublisherOptions = {}) {
    super();
    const { port = 9090 } = options;
    this.retryLimit = options.retryLimit ?? Settings.retryLimit;
    this.ackTimeout = options.ackTimeout ?? Settings.ackTimeout;
    this.fileManager = new FileManager();

    this.messageLog = this.fileManager.loadPendingMessages();
    this.wss = new WebSocketServer({ port });

    this.wss.on("connection", (ws) => this.handleConnection(ws));
    this.messageLog.forEach((msg) => this.enqueueMessage(msg));
    setInterval(() => this.fileManager.cleanOldFiles(), 60 * 60 * 1000);

    console.log(`Publisher running on ws://localhost:${port}`);
  }

  private handleConnection(ws: WebSocket) {
    const subId = uuidv4();
    this.subscribers.set(ws, { busy: false, id: subId, topics: new Set() });

    ws.on("message", (raw) => this.handleMessage(ws, raw.toString()));
    ws.on("close", () => this.subscribers.delete(ws));
  }

  private handleMessage(ws: WebSocket, raw: string) {
    try {
      const msg = JSON.parse(raw);

      if (msg.type === "ack") {
        this.handleAck(ws, msg.messageId);
      }

      if (msg.type === "replay") {
        this.handleReplay(ws, msg.payload);
      }

      if (msg.type === "subscribe") {
        const topics: string[] = msg.events ?? [];
        this.subscribers.get(ws)!.topics = new Set(topics);
        console.log(
          `Subscriber ${this.subscribers.get(ws)!.id} subscribed to: ${
            topics.join(", ") || "all topics"
          }`
        );
      }
    } catch (err) {
      console.error("Invalid subscriber message:", err);
    }
  }

  publish(event: string, data: any) {
    const payload: MessagePayload = {
      id: uuidv4(),
      event,
      data,
      timestamp: Date.now(),
      retryCount: 0,
    };
    this.messageLog.push(payload);
    this.fileManager.appendMessage(payload);
    this.enqueueMessage(payload);
  }

  private enqueueMessage(msg: MessagePayload) {
    this.queue.push(msg);
    this.flushQueue();
  }

  private flushQueue() {
    if (this.queue.length === 0) return;
    const available = Array.from(this.subscribers.entries()).filter(
      ([_, s]) => !s.busy && (s.topics.size === 0 || s.topics.has(this.queue[0].event))
    );
    if (available.length === 0) return;
    const [ws] = available[0];
    const msg = this.queue.shift()!;
    this.sendMessage(ws, msg);
  }

  private sendMessage(ws: WebSocket, msg: MessagePayload) {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(msg));
    this.subscribers.get(ws)!.busy = true;
    msg.timer = setTimeout(() => this.retryMessage(ws, msg), this.ackTimeout);
  }

  private retryMessage(ws: WebSocket, msg: MessagePayload) {
    if (msg.retryCount < this.retryLimit || this.retryLimit === 0) {
      msg.retryCount++;
      this.sendMessage(ws, msg);
    } else {
      this.subscribers.get(ws)!.busy = false;
      this.flushQueue();
    }
  }

  private handleAck(ws: WebSocket, messageId: string) {
    const msg = this.messageLog.find((m) => m.id === messageId);
    if (msg?.timer) clearTimeout(msg.timer);
    this.subscribers.get(ws)!.busy = false;
    if (msg) {
      msg.ack = true;
      this.fileManager.markMessageAcked(msg.id);
    }
    this.flushQueue();
  }

  private handleReplay(ws: WebSocket, { fromTimestamp = 0, event, ack }: ReplayRequest & { ack?: boolean }) {
    const replayMsgs = this.messageLog.filter((m) => {
      if (m.timestamp < fromTimestamp) return false;
      if (event && m.event !== event) return false;
      if (ack !== undefined && (m.ack ?? false) !== ack) return false;
      return true;
    });
    replayMsgs.forEach((msg) => ws.send(JSON.stringify(msg)));
  }

  public getStatus() {
    return {
      queueLength: this.queue.length,
      subscribers: Array.from(this.subscribers.values()).map((s) => ({
        id: s.id,
        topics: Array.from(s.topics),
      })),
      topics: Object.keys(Settings.topicRetention),
    };
  }

  public getMessageLogFiltered(filter: MessageFilter = {}) {
    const { event, ack, fromTimestamp = 0 } = filter;
    return this.messageLog.filter((m) => {
      if (m.timestamp < fromTimestamp) return false;
      if (event && m.event !== event) return false;
      if (ack !== undefined && (m.ack ?? false) !== ack) return false;
      return true;
    });
  }
}
