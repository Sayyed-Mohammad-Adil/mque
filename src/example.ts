// example.ts
import { Settings, Publisher, Subscriber, startAdminApiServer } from "./index.js";

// Configure global settings
Settings.configure({
  topicRetention: { 
    orderCreated: 7*24*60*60*1000, 
    paymentReceived: 7*24*60*60*1000,
    shipmentDispatched: 7*24*60*60*1000
  },
  retryLimit: 5,
  ackTimeout: 5000,
  logDir: "./logs",
  authUsers: { admin: "1234" }
});

// Start Publisher
const pub = new Publisher({ port: 9090 });
startAdminApiServer(pub, 8081);

// Subscribers
const sub1 = new Subscriber({ url: "ws://localhost:9090", events: ["orderCreated", "paymentReceived"] });
sub1.on("orderCreated", data => console.log("Sub1 Received orderCreated:", data));
sub1.on("paymentReceived", data => console.log("Sub1 Received paymentReceived:", data));

const sub2 = new Subscriber({ url: "ws://localhost:9090", events: ["orderCreated", "shipmentDispatched"] });
sub2.on("orderCreated", data => console.log("Sub2 Received orderCreated:", data));
sub2.on("shipmentDispatched", data => console.log("Sub2 Received shipmentDispatched:", data));

// Publish messages to multiple topics
setTimeout(() => {
  pub.publish("orderCreated", { orderId: 101, customer: "Alice" });
  pub.publish("orderCreated", { orderId: 102, customer: "Bob" });
  
  pub.publish("paymentReceived", { orderId: 101, amount: 250 });
  pub.publish("paymentReceived", { orderId: 102, amount: 500 });
  
  pub.publish("shipmentDispatched", { orderId: 101, carrier: "DHL" });
  pub.publish("shipmentDispatched", { orderId: 102, carrier: "FedEx" });
}, 1000);

// Optional: request replay from last 1 hour
setTimeout(() => {
  sub1.requestReplay({ fromTimestamp: Date.now() - 1000*60*60 });
  sub2.requestReplay({ fromTimestamp: Date.now() - 1000*60*60 });
}, 2000);
