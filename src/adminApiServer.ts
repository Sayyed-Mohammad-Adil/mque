// server/adminApi.ts
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Publisher } from "./publisher.js";
import { Settings } from "./settings.js";

/**
 * Middleware: Basic Auth
 */
function basicAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Basic ")) {
    return res
      .status(401)
      .setHeader("WWW-Authenticate", "Basic")
      .json({ error: "Unauthorized" });
  }

  const base64Credentials = authHeader.split(" ")[1];
  const credentials = Buffer.from(base64Credentials, "base64").toString("utf8");
  const [username, password] = credentials.split(":");

  const validPassword = Settings.authUsers[username];
  if (!validPassword || validPassword !== password) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  (req as any).user = { username };
  next();
}

/**
 * Middleware: JWT Auth
 */
function jwtAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token required" });
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, Settings.jwtSecret);
    (req as any).user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid token" });
  }
}

export function startAdminApiServer(pub: Publisher, port = 8081) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  // Login route for JWT
  app.post("/login", (req: Request, res: Response) => {
    const { username, password } = req.body;
    const validPassword = Settings.authUsers[username];
    if (!validPassword || validPassword !== password) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign({ username }, Settings.jwtSecret, {
      expiresIn: "1h",
    });

    res.json({ token });
  });

  // Protected routes: use JWT if available, otherwise fallback to Basic Auth
  app.use((req, res, next) => {
    if (req.headers.authorization?.startsWith("Bearer ")) {
      return jwtAuth(req, res, next);
    } else {
      return basicAuth(req, res, next);
    }
  });

  // Status
  app.get("/status", (_req: Request, res: Response) => {
    const status = pub.getStatus();
    res.json(status);
  });

  // Replay with filters
  app.get("/replay", (req: Request, res: Response) => {
    const topic = req.query.topic as string;
    const from = Number(req.query.from) || 0;
    const ackQuery = req.query.ack as string;

    let ack: boolean | undefined;
    if (ackQuery === "true") ack = true;
    else if (ackQuery === "false") ack = false;

    const messages = pub.getMessageLogFiltered({
      event: topic,
      fromTimestamp: from,
      ack,
    });
    res.json(messages);
  });

  app.listen(port, () => {
    console.log(`🔐 MSQE Server running at http://localhost:${port}`);
    console.log(`
      /\\    \\                 /\\    \\                /::\\    \\                /\\    \\         
     /::\\____\\               /::\\    \\              /::::\\    \\              /::\\    \\        
    /::::|   |              /::::\\    \\            /::::::\\    \\            /::::\\    \\       
   /:::::|   |             /::::::\\    \\          /::::::::\\    \\          /::::::\\    \\      
  /::::::|   |            /:::/\\:::\\    \\        /:::/~~\\:::\\    \\        /:::/\\:::\\    \\     
 /:::/|::|   |           /:::/__\\:::\\    \\      /:::/    \\:::\\    \\      /:::/__\\:::\\    \\    
/:::/ |::|   |           \\:::\\   \\:::\\    \\    /:::/    / \\:::\\    \\    /::::\\   \\:::\\    \\   
/:::/  |::|___|______   ___\\:::\\   \\:::\\    \\  /:::/____/   \\:::\\____\\  /::::::\\   \\:::\\    \\  
\\::/   |::::::::\\    \\ /\\   \\:::\\   \\:::\\    \\|:::|    |     |:::|    |/:::/\\:::\\   \\:::\\    \\ 
/:::/  |:::::::::\\____Y::\\   \\:::\\   \\:::\\____\\:::|____|     |:::|____/:::/__\\:::\\   \\:::\\____\\
\\::/   / ~~~~~/:::/    |:::\\   \\:::\\   \\::/    /\\:::\\   _\\___/:::/    /\\:::\\   \\:::\\   \\::/    /
 \\/____/      /:::/    / \\:::\\   \\:::\\   \\/____/  \\:::\\ |::| /:::/    /  \\:::\\   \\:::\\   \\/____/ 
             /:::/    /   \\:::\\   \\:::\\    \\       \\:::\\|::|/:::/    /    \\:::\\   \\:::\\    \\     
            /:::/    /     \\:::\\   \\:::\\____\\       \\::::::::::/    /      \\:::\\   \\:::\\____\\    
           /:::/    /       \\:::\\  /:::/    /        \\::::::::/    /        \\:::\\   \\::/    /    
          /:::/    /         \\:::\\/:::/    /          \\::::::/    /          \\:::\\   \\/____/     
         /:::/    /           \\::::::/    /            \\::::/____/            \\:::\\    \\         
        /:::/    /             \\::::/    /              |::|    |              \\:::\\____\\        
        \\::/    /               \\::/    /               |::|____|               \\::/    /        
         \\/____/                 \\/____/                 ~~                      \\/____/          
`);
  });
}
