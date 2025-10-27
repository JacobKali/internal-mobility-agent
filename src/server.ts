import "dotenv/config";
import express from "express";
import { internalMobilityAgent } from "./agent.js";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
app.use(express.json({ limit: "1mb" }));

// serve static frontend from /public
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "..", "public");
app.use(express.static(publicDir));

app.post("/agent", async (req, res) => {
    try {
        const { prompt, toolsEnabled = false}  = req.body ?? {};
        if (!prompt) {
            return res.status(400).json({ error: "Prompt is required" });
        }

        const response = await internalMobilityAgent({ prompt, toolsEnabled });
        return res.json({ response });
    } catch (e: any) {
        console.error(e);
        return res.status(500).json({ error: e.message ?? "Agent error" });
    }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
    console.log(`Agent listening on http://localhost:${port}`);
});