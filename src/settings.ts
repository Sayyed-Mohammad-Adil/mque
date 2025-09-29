export interface SettingsOptions {
  topicRetention?: Record<string, number>;
  retryLimit?: number;
  ackTimeout?: number;
  logDir?: string;
  authUsers?: { [username: string]: string };
  jwtSecret?: string;
}

export class Settings {
  static topicRetention: Record<string, number> = {};
  static retryLimit = 3;
  static ackTimeout = 5000;
  static logDir = "/var/log/ws-queue";
  static authUsers: { [username: string]: string } = {};
  static jwtSecret = "default_secret"; // should be overridden in production

  static configure(options: SettingsOptions) {
    if (options.topicRetention) this.topicRetention = options.topicRetention;
    if (options.retryLimit !== undefined) this.retryLimit = options.retryLimit;
    if (options.ackTimeout !== undefined) this.ackTimeout = options.ackTimeout;
    if (options.logDir) this.logDir = options.logDir;
    if (options.authUsers) this.authUsers = options.authUsers;
    if (options.jwtSecret) this.jwtSecret = options.jwtSecret;
  }
}
