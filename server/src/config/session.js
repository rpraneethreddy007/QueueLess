import session from "express-session";
import connectPgSimple from "connect-pg-simple";

import pool from "./database.js";
import env from "./env.js";

// Create the PostgreSQL-backed session store.
const PostgreSQLStore = connectPgSimple(session);

const sessionStore = new PostgreSQLStore({
  pool,
  tableName: "session",
  createTableIfMissing: false,
  pruneSessionInterval: 15 * 60,
});

// Configure Express session middleware.
const sessionMiddleware = session({
  name: "queueless.sid",
  secret: env.SESSION_SECRET,
  store: sessionStore,

  resave: false,
  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: env.SESSION_MAX_AGE_MS,
  },
});

export default sessionMiddleware;
