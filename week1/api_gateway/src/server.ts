import http = require("http");
const { ratelimiter } = require("./ratelimiter"); 
const  { validateRequest } = require("./validation");

 function logRequest(method : string , path : string , statusCode: number , latencyMs : number) {
    const timestamp  = new Date().toISOString();
    console.log(`[${timestamp}] ${method.padEnd(6)} ${path.padEnd(20)} ${statusCode} ${latencyMs}ms`);    
}

const VALID_API_KEYS = ["sk_test_123abc", "sk_test_456def", "sk_test_789ghi"];

function authenticateRequest(req: any , res : any): boolean { 
    const apiKey = req.headers["x-api-key"]

    if(!apiKey) {
     res.writeHead(401 , { "content-type": "application/json"}); 
        res.end(JSON.stringify({ error: "missing API key" }));
        console.log(`[Auth failed] Missing api key`);
        return false;
    }

    if(!VALID_API_KEYS.includes(apiKey)) {
         res.writeHead(401 , { "content-type": "application/json"}); 
           res.end(JSON.stringify({ error: "Invalid API key" }));
        console.log(`[Auth Failed] Invalid api key : ${apiKey.slice(0 ,4)}....`);
        return false;
    } 
    console.log(`[Auth success] user authenicated with key : ${apiKey.slice(0 , 4)}....`);
    return true;   
}

const gateway = http.createServer((req ,res) => {
     const start  = Date.now();
    const method = req.method || "";
    const url = req.url || ""; 
    
    if(url.startsWith("/apihealth")) {
         res.writeHead(200 , {"content-type"  : "application/json"}); 
         res.end(JSON.stringify({"status" : "gateway-ok"})); 
        const latency = Date.now() - start; 
        logRequest(method , "/apihealth", res.statusCode, latency); 
    }
    else if(url.startsWith("/get")) {
         const start = Date.now(); 
         if(!ratelimiter(req , res)) {
             return ; 
         }
         if(!authenticateRequest(req, res)) {
             return ;
         }
         if(!validateRequest(req , res, url)) {
             return ;
         }
        const proxyReq  = http.request({
              hostname: "localhost", 
              port : 4000 ,
              path : req.url, 
              method : req.method , 
              headers : req.headers
         });
         proxyReq.on("response" , proxyReq => {
             res.writeHead(proxyReq.statusCode! , proxyReq.headers);
             proxyReq.pipe(res);
              const latency = Date.now() - start; 
           logRequest(method , "/get", res.statusCode, latency); 
         })
         req.pipe(proxyReq);
    }
     else if(url.startsWith("/me")) {
         const start = Date.now(); 
         if(!ratelimiter(req , res)) {
             return ;
         }
           if(!authenticateRequest(req, res)) {
             return ;
         }
        const proxyReq  = http.request({
              hostname: "localhost", 
              port : 4000 ,
              path : req.url, 
              method : req.method , 
              headers : req.headers
         });
         proxyReq.on("response" , proxyReq => {
             res.writeHead(proxyReq.statusCode! , proxyReq.headers);
             proxyReq.pipe(res);
                    const latency = Date.now() - start; 
           logRequest(method , "/me", res.statusCode, latency); 
         })
         req.pipe(proxyReq);
    }
       else if(url.startsWith("/put")) {
         const start = Date.now(); 
         if(!ratelimiter(req , res)) {
             return;
         }
         if(!authenticateRequest(req, res)) {
             return;
         }
        
        let body = ""; // body comes in chunl wait for full body to arrive
        req.on("data", (chunk) => {
              body += chunk;
        }); 
        
        req.on("end", () => { // check after body is processed
            try {
                const data = JSON.parse(body);
                
                if (!data.key || !data.value) {
                    res.writeHead(400, { "content-type": "application/json" });
                    res.end(JSON.stringify({ error: "Missing key or value" }));
                    console.log(`[Validation Failed] PUT missing fields`);
                    return;
                }
                
                console.log(`[Validation Success] PUT has key and value`);
                
                // Validation passed, proxy to backend
                const proxyReq = http.request({
                      hostname: "localhost", 
                      port : 4000 ,
                      path : req.url, 
                      method : req.method , 
                      headers : req.headers
                 });
                 
                 proxyReq.on("response", (proxyRes) => {
                     res.writeHead(proxyRes.statusCode!, proxyRes.headers);
                     proxyRes.pipe(res);
                     const latency = Date.now() - start; 
                     logRequest(method, "/put", res.statusCode, latency); 
                 });
                 
                 proxyReq.end(body);
                 
            } catch (err) {
                res.writeHead(400, { "content-type": "application/json" });
                res.end(JSON.stringify({ error: "Invalid JSON" }));
                console.log(`[Validation Failed] PUT invalid JSON`);
            }
        });
    }
})
const port = 3000; 
console.log(`api-gatewayis running at ${port}`);
 gateway.listen(port)
