import WebSocket from "ws";
import { EventEmitter } from "events";
import { SubscriberOptions, MessagePayload, ReplayRequest } from "./types.js";
export class Subscriber extends EventEmitter {
  private ws: WebSocket;
  private events: Set<string>;

  constructor(options: SubscriberOptions) {
    super();
    const { url, events = [] } = options;
    this.events = new Set(events);

    this.ws = new WebSocket(url);

    // Connection opened
    this.ws.on("open", () => {
      console.log(`Subscriber connected to ${url}`);
      if (events.length > 0) {
        console.log("Subscribed to topics:", events.join(", "));
      } else {
        console.log("Subscribed to all topics");
      }
      this.ws.send(JSON.stringify({ type: "subscribe", events }));
    });

    // Handle incoming messages
    this.ws.on("message", raw => this.handleMessage(raw.toString()));

    // Connection closed
    this.ws.on("close", () => console.log("Subscriber disconnected"));
    this.ws.on("error", err => console.error("WebSocket error:", err));
  }

  private handleMessage(raw: string) {
    try {
      const msg: MessagePayload = JSON.parse(raw);

      // Only handle messages for subscribed topics
      if (this.events.size === 0 || this.events.has(msg.event)) {
        console.log(`Received message on topic "${msg.event}":`, msg.data);
        this.emit(msg.event, msg.data);
        this.ack(msg.id);
      } else {
        console.log(`Ignored message on topic "${msg.event}"`);
      }
    } catch (err) {
      console.error("Invalid message received:", err);
    }
  }

  private ack(messageId: string) {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "ack", messageId }));
      
    //    this.FileManager.markMessageAcked(messageId);
    }
  }

  public requestReplay(replay: ReplayRequest = {}) {
    if (this.ws.readyState === WebSocket.OPEN) {
      console.log("Requesting replay for:", replay.event ?? "all topics");
      this.ws.send(JSON.stringify({ type: "replay", payload: replay }));
    }
  }
}
