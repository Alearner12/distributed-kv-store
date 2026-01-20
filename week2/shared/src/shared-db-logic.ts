import sqlite3 from "sqlite3";
import path from "path";

interface KeyValueRow { // describes the shape of each row in the database version is used for conflict 
    // resolution for peer to peer sync
    key: string;
    value: string;
    timestamp: number;
    ttl: number | null;
    is_tombstone: number;
    created_at: number;
    updated_at: number;
    version: number;
}

class Database {
    private db: sqlite3.Database;
    private nodeId: string;

    constructor(nodeId: string, dataPath: string) { // intializes the db connection for this node take 
        // node id and path as a parameter
        this.nodeId = nodeId;
        const dbPath = path.join(dataPath, "store.db");
        this.db = new sqlite3.Database(dbPath, (err) => {
            if (err) console.error(`[${nodeId}] Connection error:`, err);
            else console.log(`[${nodeId}] Connected to SQLite`);
        });
    }

    async initDatabase(): Promise<void> { // create the keyvalue table if does not exist 
        // adds indexes for updated _at version for fast queries  
        return new Promise((resolve, reject) => {
            const sql = `
                CREATE TABLE IF NOT EXISTS keyvalue (
                    key TEXT PRIMARY KEY,
                    value TEXT,
                    timestamp BIGINT,
                    ttl INTEGER,
                    is_tombstone INTEGER DEFAULT 0,
                    created_at BIGINT,
                    updated_at BIGINT,
                    version BIGINT DEFAULT 1
                );
                CREATE INDEX IF NOT EXISTS idx_updated_at ON keyvalue(updated_at);
                CREATE INDEX IF NOT EXISTS idx_version ON keyvalue(version);
            `;

            this.db.exec(sql, (err) => {
                if (err) {
                    console.error(`[${this.nodeId}] Schema error:`, err);
                    reject(err);
                } else {
                    console.log(`[${this.nodeId}] Schema initialized`);
                    resolve();
                }
            });
        });
    }

    async getValue(key: string): Promise<string | null> {
        // return a value by key if key  is not null , not soft deleted and key's ttl is not expired
        return new Promise((resolve, reject) => {
            const sql = "SELECT value, ttl, updated_at, is_tombstone FROM keyvalue WHERE key = ?";
            this.db.get(sql, [key], (err: any, row: KeyValueRow) => {
                if (err) reject(err);
                else if (!row) resolve(null);
                else if (row.is_tombstone === 1) resolve(null);
                else if (row.ttl && Date.now() > row.updated_at + (row.ttl * 1000)) resolve(null);
                else resolve(row.value);
            });
        });
    }
    // store a value with optional ttl and version , if key exist only updates if incoming versio is higher 
    // where version is > ensure last write wins by version not timestamp
    async putValue(key: string, value: string, ttl?: number, version: number = Date.now()): Promise<void> {
        return new Promise((resolve, reject) => {
            const now = Date.now();
            const sql = `
                INSERT INTO keyvalue (key, value, timestamp, ttl, is_tombstone, created_at, updated_at, version) 
                VALUES (?, ?, ?, ?, 0, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET 
                value = ?, timestamp = ?, ttl = ?, updated_at = ?, version = ?
                WHERE version < ? `;
            this.db.run(sql, [key, value, now, ttl || null, now, now, version, value, now, ttl || null, now, version, version], (err) => {
                if (err) reject(err);
                else {
                    console.log(`[${this.nodeId}] PUT: ${key} (v${version})`);
                    resolve();
                }
            });
        });
    }
    // soft deletes a key set tombstone  =1 , increment version for sync already
    async deleteValue(key: string): Promise<void> {
        return new Promise((resolve, reject) => {
            const sql = `UPDATE keyvalue SET is_tombstone = 1, updated_at = ?, version = version + 1 WHERE key = ?`;
            this.db.run(sql, [Date.now(), key], (err) => {
                if (err) reject(err);
                else {
                    console.log(`[${this.nodeId}] DELETE: ${key}`);
                    resolve();
                }
            });
        });
    }
    // return all rows with version > since version used for peer to peer sync give me all changes sincy my last sync 
    async getChangesSince(sinceVersion: number): Promise<KeyValueRow[]> {
        return new Promise((resolve, reject) => {
            const sql = `SELECT key, value, timestamp, ttl, is_tombstone, created_at, updated_at, version FROM keyvalue WHERE version > ? ORDER BY version ASC`;
            this.db.all(sql, [sinceVersion], (err: any, rows: KeyValueRow[]) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });
    }
    // accepts a change from another node only applies if incoming version is higher than local
    async applyRemoteChange(change: KeyValueRow): Promise<void> {
        return new Promise((resolve, reject) => {
            const sql = `
                INSERT INTO keyvalue (key, value, timestamp, ttl, is_tombstone, created_at, updated_at, version) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET 
                value = ?, timestamp = ?, ttl = ?, is_tombstone = ?, updated_at = ?, version = ?
                WHERE version < ?
            `;
            this.db.run(sql, [change.key, change.value, change.timestamp, change.ttl, change.is_tombstone, change.created_at, change.updated_at, change.version, change.value, change.timestamp, change.ttl, change.is_tombstone, change.updated_at, change.version, change.version], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
    }
    // return the highest version in the database used to track sync state
    async getMaxVersion(): Promise<number> {
        return new Promise((resolve, reject) => {
            const sql = "SELECT MAX(version) as maxVersion FROM keyvalue";
            this.db.get(sql, [], (err: any, row: any) => {
                if (err) reject(err);
                else resolve(row?.maxVersion || 0);
            });
        });
    }
    // closes the sqllite connection 
    async close(): Promise<void> {
        return new Promise((resolve, reject) => {
            this.db.close((err) => {
                if (err) reject(err);
                else resolve();
            });
        });
    }
    // return the node id for logging and debugging
    getNodeId(): string {
        return this.nodeId;
    }
}

export default Database;