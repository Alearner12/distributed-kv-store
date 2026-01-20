import express from "express";
import path from "path";

import Database from "../../shared/src/shared-db-logic.js";

const app = express();
const port = 4002;
const NODE_ID = "node2";


// middleware to parse json bodies standard for apis
app.use(express.json());
const db = new Database(NODE_ID, path.join(__dirname, "../data"));



//api endpoints , using gget fo reading and post for writing

app.get("/health", async (req, res) => {
    const maxi = await db.getMaxVersion();
    res.json({
        status: "ok",
        node_id: NODE_ID,
        maxi
    });
});

app.get("/getValue", async (req, res) => {
    const key = req.query.key as string;
    const value = await db.getValue(key);
    res.json({ key, value });
});

app.post("/setValue", async (req, res) => {
    const { key, value } = req.body;
    await db.putValue(key, value);
    res.json({ Success: true, message: `Stored ${key} : ${value} on ${NODE_ID}` });
});


// allow clients to delete keys set is_tombstone to true
app.delete("/deleteValue", async (req, res) => {
    const key = req.query.key as string;
    await db.deleteValue(key); // uses soft deletes
    res.json({ success: true })
});

//get sync/change critical for replication 
// other nodes can call this from this node who calls it 
// example node2 asks node1 what changes  since version 5
app.get("/sync/changes", async (req, res) => {
    const sinceversion = parseInt(req.query.since as string) || 0;
    const changes = await db.getChangesSince(sinceversion);
    res.json({ changes });
});


//post sync/apply other nodes can push changes to this node who calls it 
// replication service or other nodes , example node1 tells node2
// here are changes apply them 
app.post("/sync/apply", async (req, res) => {
    const { changes } = req.body;
    for (const change of changes) {
        await db.applyRemoteChange(change);
    }
    res.json({ success: true, applied: changes.length })
});

(async () => {
    await db.initDatabase();
    app.listen(port, () => {
        console.log(`Node ${NODE_ID} is running on port ${port}`);
    });
})();



