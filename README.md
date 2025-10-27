## StackOne Interview - Local Setup

### Prerequisites
- Node.js 18+ (20+ recommended)
- npm 9+

### 1) Install dependencies
```bash
npm install
```

### 2) Environment variables
Create a `.env` file in the project root with your credentials then edit `.env` and set the values:
- OPENAI_API_KEY: Your OpenAI API key
- BAMBOO_API_KEY: Your BambooHR API key (API key, not password)
- BAMBOO_SUBDOMAIN: Your BambooHR subdomain (the "yourcompany" part of `https://yourcompany.bamboohr.com`)
- PORT (optional): Port for the local server (default 3000)

Example `.env`:
```bash
OPENAI_API_KEY=sk-...
BAMBOO_API_KEY=abc123...
BAMBOO_SUBDOMAIN=yourcompany
PORT=3000
```

Notes:
- Env is loaded via dotenv. `OPENAI_API_KEY` is validated at startup.
- BambooHR tooling requires both `BAMBOO_API_KEY` and `BAMBOO_SUBDOMAIN`.

### 3) Run the dev server
```bash
npm run dev
```
This starts the Express server with ts-node at `http://localhost:3000` (or the port from `PORT`).

### 4) Frontend
Static files are served from `public/`. Open `http://localhost:3000` to view the UI.

### 5) Agent endpoint
The agent is exposed at:
```http
POST /agent
Content-Type: application/json
{
  "prompt": "...",
  "toolsEnabled": true
}
```
- Set `toolsEnabled` to `true` to allow HRIS/BambooHR tool usage.

### Troubleshooting
- Ensure `.env` is present and keys are correct.
- Check console logs for missing env errors.
- If the port is in use, set `PORT` to another value in `.env`.
