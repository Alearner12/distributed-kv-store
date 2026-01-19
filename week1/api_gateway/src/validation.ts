function validateRequest(req: any, res: any, url: string): boolean {
    // Only validate GET /get (synchronous, no body)
    if (url.startsWith("/get")) {
        const parsedUrl = new URL(url, "http://localhost");
        const key = parsedUrl.searchParams.get("key");
        
        if (!key) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ error: "Missing 'key' query parameter" }));
            console.log(`[Validation Failed] GET /get missing key`);
            return false;
        }
        
        console.log(`[Validation Success] GET /get has key: ${key}`);
        return true;
    }
    
    // Other routes (/me, /put) handle validation in their route handlers
    return true;
}

module.exports = { validateRequest };