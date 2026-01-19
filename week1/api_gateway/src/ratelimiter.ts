const ratelimts : Map<string ,  {count  : number , resetTime : number} > = new Map();

 const ratelimiter = (req : any , res : any) : boolean => {
     const clientIp = req.socket.remoteAddress; // get client ip 
     const now = Date.now(); 
     const maxrequest = 10; 
     const Window_ms = 60*1000;

     let bucket = ratelimts.get(clientIp); 
     // case 1 when no bucket exist from this ip 
     if(!bucket) { 
        ratelimts.set(clientIp , {count : 1, resetTime: now + Window_ms}); 
        return true; 
     }
     /// case 2: time window expired reset bucket
     if(now > bucket.resetTime) {
         bucket.count = 1; 
         bucket.resetTime = now + Window_ms;
         return true;
     }
     // case 3 : limit exceeded; bukcet is spilling , 
     if(bucket.count >= maxrequest) {
         res.writeHead(429 , {"content-type": "application/json"}); 
         res.end(JSON.stringify({error : "Rate limit exceeded limit"}));
         console.log(`[Rate limit] IP${clientIp} exceeded time`);
         return false; 
     }
     bucket.count++;  // if within limit fill the bucket
     return true;
}

module.exports = { ratelimiter }; 

