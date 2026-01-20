import axios from "axios";

const nodes = [
    "http://localhost:4001",
    "http://localhost:4002",
    "http://localhost:4003"
]

const cursors: Record<string, number> = {}; //memory of replicator 

nodes.forEach(node => { // intialize cursor for each node
    cursors[node] = 0;
});

// it solves the problem of updating the same data multiple times in each round

//polling loop loop through all nodse gets the last seen version from our 
// cursor memory makes the http get request of each nodes can be later replaced 
// by websockets or message queues 


async function pollNodes() { // loop through every node to find new changes 
    for (const sourceNode of nodes) {
        try {
            // read from memory where did we leave off for this node
            const lastseenservice = cursors[sourceNode];
            // poll through node "give me change  > last seen versio"
            const response = await axios.get(`${sourceNode}/sync/changes?since=${lastseenservice}`);
            const { changes } = response.data;
            // check if we get any changes  
            if (changes && changes.length > 0) {
                console.log(`[${sourceNode}] found ${changes.length} new changes`);
                // we need to send this data to everyone else 
                // identify targets everyone except the source 
                const targets = nodes.filter(node => node !== sourceNode);
                for (const target of targets) {
                    try {
                        await axios.post(`${target}/sync/apply`, { changes });
                        console.log(`   -> pushed to ${target}`);
                    } catch (error: any) {
                        console.log(`Failed to send changes to ${target}`);
                    }
                }

                // Update cursor
                const maxVersion = changes[changes.length - 1].version;
                if (maxVersion > cursors[sourceNode]) {
                    cursors[sourceNode] = maxVersion;
                }
            }
        } catch (error: any) {
            console.log(`Failed to poll node ${sourceNode}`);
        }
    };
};

const interval_ms = 5000;
console.log(`[Replicator] service started , syncing every ${interval_ms} ms`);
console.log(`[Replicator] Nodes : ${nodes.join(", ")}`);

pollNodes();
setInterval(pollNodes, interval_ms);


