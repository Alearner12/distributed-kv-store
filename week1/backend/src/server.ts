import http = require("http");
const { initDatabase , getValue  , putValue , deleteValue } = require("./database"); 

function logRequest(method : string , path : string , statusCode: number , latencyMs : number) {
    const timestamp  = new Date().toISOString();
    console.log(`[${timestamp}] ${method.padEnd(6)} ${path.padEnd(20)} ${statusCode} ${latencyMs}ms`);    
}
const server = http.createServer(async (req, res) => {
    const method = req.method || "";
    const url = req.url || "";

    if (url === "/health") {
        const start = Date.now();
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok" }));
        const latency = Date.now() - start; 
        logRequest(method , "/health", res.statusCode, latency); 
    }
     else if (url === "/me") {
        const start = Date.now();
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "u do not who are u " }));
          const latency = Date.now() - start; 
         logRequest(method , "/me", res.statusCode, latency);
    } else if (method === "PUT" && url.startsWith("/put")) {
        const start = Date.now();
        let body = "";
        req.on("data", chunk => {
            body += chunk;
        });
        req.on("end", async () => {
            let data: { key: string; value: string , ttl : number } | null = null;
            try {
                data = JSON.parse(body);
            } catch {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ error: "invalid json" }));
                 const latency = Date.now() - start;  // where is 'start'?
             logRequest(method, "/put", res.statusCode, latency);
                return;
            }
            if (!data || typeof data.key !== "string" || typeof data.value !== "string") {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ error: "key and value required" }));
                 const latency = Date.now() - start; 
                 logRequest(method, "/put", res.statusCode, latency); 
                return;
            }

            const { key, value , ttl } = data;
            if(key.length > 255 || !/^[a-zA-Z0-9_-]+$/.test(key)) {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ error: "Invalid key format" }));
                const latency = Date.now() - start;
                logRequest(method , "/put" , res.statusCode  , latency);
            }

            if(value.length > 10000) {
                 res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ error: "Value too large" }));
                const latency = Date.now()  - start; 
                logRequest(method , "/put", res.statusCode , latency);
                return ;
            }
            await putValue(key , value , ttl);
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: true }));
            const latency = Date.now() - start;  // where is 'start'?
             logRequest(method, "/put", res.statusCode, latency);
        });
    } else if (method === "GET" && url.startsWith("/get")) {
        const start = Date.now(); 
        const fullUrl = new URL(url, `http://${req.headers.host}`);
        const key = fullUrl.searchParams.get("key");
        if (!key) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "key is required" }));
             const latency = Date.now() - start;  
             logRequest(method, "/get", res.statusCode, latency);
            return;
        }
        if(key.length > 255 || !/^[a-zA-Z0-9_-]+$/.test(key)) {
             res.writeHead(400 , { "content-type" : "application/json"});
             res.end(JSON.stringify({error : "Invalid key format"}));
             return ;
        }
        try { 
            const value = await getValue(key);
        if (value === null) {
            res.writeHead(404, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "not found" }));
            const latency = Date.now() - start;  
             logRequest(method, "/get", res.statusCode, latency);
            return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ value }));
           const latency = Date.now() - start;   
             logRequest(method, "/get", res.statusCode, latency);
    }  catch(err)  { res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "database error" }));
            }
        }
      else {
        const start = Date.now();
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not Found");
         const latency = Date.now() - start;  
             logRequest(method, "/404", res.statusCode, latency);
    }
});
initDatabase().then(() => {
    console.log("Database initialized");
    server.listen(4000, () => {
        console.log("Server is listening on port 4000");
    });
}).catch((err: any) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
});

