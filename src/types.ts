export interface MessagePayload {
  id: string;
  event: string;
  data: any;
  timestamp: number;
  retryCount: number;
  timer?: NodeJS.Timeout;
  ack?: boolean; 
}

export interface ReplayRequest {
  fromTimestamp?: number;
  event?: string; // optional, undefined if not provided
}

export interface PublisherOptions {
  port?: number;
  retryLimit?: number;
  ackTimeout?: number;
}

export interface SubscriberOptions {
  url: string;
  events?: string[];
}
