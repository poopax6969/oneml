import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import sqlite3 from "sqlite3";
import functions from "firebase-functions";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- SQLite connection
const dbPath = path.join(__dirname, "assets", "products.db");
const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
  if (err) console.error("Failed to open DB", err);
  else console.log("SQLite ready:", dbPath);
});

// --- Helpers
const rowsAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const oneAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });

const calcPour = (price, size, ml) => {
  if (!price || !size || !ml) return 0;
  return (price / size) * ml; // spreadsheet: N/O * L
};

// --- Express app
const app = express();
app.use(cors());
app.use(express.json());

// Map high-level library groups to DB Type values
const GROUPS = {
  Spirits: ["Gin", "Vodka", "Rum", "Scotch", "Whiskey", "Tequila", "Bourbon", "Rye"],
  Liqueurs: ["Liqueur"],
  Amari: ["Amaro", "Amari"],
  Vermouths: ["Vermouth"],
  Citrus: ["Citrus"],
  Juice: ["Juice"],
  Syrup: ["Syrup"],
};

// --- Routes
app.get("/health", (_req, res) => res.json({ ok: true }));

// Distinct type & origin lists
app.get("/meta", async (_req, res) => {
  try {
    const types = await rowsAsync("SELECT DISTINCT Type FROM products ORDER BY Type");
    const origins = await rowsAsync(
      "SELECT DISTINCT [Country of Origin] as origin FROM products WHERE [Country of Origin] IS NOT NULL ORDER BY origin"
    );
    res.json({
      types: types.map((r) => r.Type),
      origins: origins.map((r) => r.origin),
      groups: GROUPS,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Product search + filters (server-side pagination)
app.get("/products", async (req, res) => {
  try {
    const { q = "", type, group, origin, limit = 50, offset = 0 } = req.query;

    const params = [];
    const where = [];

    if (q) {
      where.push("(Product LIKE ?)");
      params.push(`%${q}%`);
    }

    if (type) {
      where.push("Type = ?");
      params.push(type);
    }

    if (group && GROUPS[group]) {
      where.push(`Type IN (${GROUPS[group].map(() => "?").join(",")})`);
      params.push(...GROUPS[group]);
    }

    if (origin) {
      where.push("[Country of Origin] = ?");
      params.push(origin);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const rows = await rowsAsync(
      `SELECT rowid as id, Product, Type, Price, Size, [Country of Origin] as origin
       FROM products ${whereSql}
       ORDER BY Product
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), Number(offset)]
    );

    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Get a single product
app.get("/products/:id", async (req, res) => {
  try {
    const row = await oneAsync(
      `SELECT rowid as id, Product, Type, Price, Size, [Country of Origin] as origin
       FROM products WHERE rowid = ?`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ error: "Not found" });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Calculate pour cost for a given product and ml
app.get("/pour", async (req, res) => {
  try {
    const { id, ml } = req.query;
    const row = await oneAsync(
      `SELECT Price, Size FROM products WHERE rowid = ?`,
      [id]
    );
    if (!row) return res.status(404).json({ error: "Not found" });
    const pour = calcPour(Number(row.Price), Number(row.Size), Number(ml));
    res.json({ pour });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Export as Firebase function
export const api = functions.https.onRequest(app);
