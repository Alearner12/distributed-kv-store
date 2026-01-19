const sqlite3 = require("sqlite3");
const path = require("path");


const dbpath = path.join(__dirname, "../data/store.db"); 

const db = new sqlite3.Database(dbpath , (err : any) => {
     if(err) {
         console.log("Database connection error" , err);
     }
     else {
         console.log("Connected to sqllite database");
     }
    });

const initDatabase = (): Promise<void> => {
    return new Promise((resolve, reject) => {
        const sql = `CREATE TABLE IF NOT EXISTS keyvalue (
            key TEXT PRIMARY KEY,
            value TEXT,
            timestamp BIGINT,
            ttl INTEGER,
            is_tombstone INTEGER DEFAULT 0,
            created_at BIGINT,
            updated_at BIGINT
        )`;
        db.run(sql , (err : any ) => {
             if(err) {
                 console.log("Table creation error" , err);
                 reject(err);
             }
             else {
                 console.log("Table created successfully with cassandra - aligned schema");
                 resolve();
             }
        });
     }); 
}

 const getValue = (key : string): Promise<string  | null> => {
     return new Promise((resolve, reject) => {
        const sql = "SELECT value, ttl, updated_at, is_tombstone from keyvalue where key = ?"

        db.get(sql , [key]  ,(err: any , row : any ) => {
             if(err) {
                 console.log("Table creation error" , err);
                 reject(err);
             }
             else {
                 if(!row) {
                      resolve(null); 
                      return ; 
                 }
                 // chec if tombstone (soft deleted) 
                 if(row.is_tombstone === 1) {
                     console.log(`Key  ${key} is tombstoned`);
                     resolve(null);
                     return ;
                 }
                 // check if ttl expired 
                 if(row.ttl) {
                     const now = Date.now();
                     const createdTime = parseInt(row.updated_at);
                     const expiryTime = createdTime + (row.ttl * 1000);
                     if(now > expiryTime) {
                        console.log(`key ${key} has expired`);
                        resolve(null); 
                        return ;
                     }
                 }
                 resolve(row.value);
             }
        });
     }); 
}

const putValue = (key : string , value : string , ttl? : number): Promise < void > =>  {
     return new Promise((resolve , reject) => {
     const timestamp  = BigInt(Date.now());
     const now = BigInt(Date.now());
     const sql = "INSERT OR REPLACE INTO keyvalue (key, value, timestamp, ttl , is_tombstone ,created_at , updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)";
     db.run(sql , [key , value , Date.now() , ttl || null , Date.now() , Date.now()] , (err : any) =>{
          if(err) {
             reject(err); 
          }
          else {
            console.log(`Stored : ${key} (TTL : ${ttl || 'never'})`);
            resolve();
          }
        });
     });
}

const deleteValue = (key : string) : Promise < void > => {
      return new Promise((resolve , reject) => {

         const timestamp = BigInt(Date.now());
           const sql = "UPDATE keyvalue SET is_tombstone = 1 , updated_at = ? WHERE key = ?";

           db.run(sql  , [Date.now() , key] , (err : any) => {
             if(err) {
                 reject(err);
             }
             else {
                 console.log(`Tombstoned : ${key}`);
                 resolve();
             }
           })
      })
}

module.exports = { initDatabase, getValue, putValue, deleteValue };