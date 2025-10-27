import { z } from "zod";
import { tool } from "ai";

function authHeader(): string {
    const key = process.env.BAMBOO_API_KEY;
    if (!key) throw new Error("BAMBOO_API_KEY is not set");
    return "Basic " + Buffer.from(`${key}:x`).toString("base64");
}

const parseSkills = (s?: string): string[] =>
    (s || "")
      .toLowerCase()
      .split(/[,;|]/g)
      .map(t => t.trim())
      .flatMap(t => t.split(/\s+/g))
      .map(t => t.replace(/[^a-z0-9\+\-#\.]/g, ""))
      .filter(Boolean);

type Employee = {
    id: string;
    name: string;
    title: string;
    department: string;
    location: string;
    supervisor: string;
    skills: string[];
    score?: number;
};


export const searchBamboo = tool({
    description: "Fetch internal employees from BambooHR (custom report). Use when you need real employee records to match against a JD. " +
        "Inputs: optional skills[], limit (1–10). Returns: candidates[]. " +
        "Prefer this over guessing. Avoid passing skills unless you want pre-filtering; ranking is better done by ranker_score.",
    inputSchema : z.object({
        skills: z.array(z.string()).default([]),
        limit: z.number().int().min(1).max(10).default(10),
    }),
    execute: async ({skills, limit}) => {
        const sub = process.env.BAMBOO_SUBDOMAIN;
        if (!sub) throw new Error("BAMBOO_SUBDOMAIN is not set");

        const headers = {
            Authorization: authHeader(),
            Accept: "application/json",
            "Content-Type": "application/json",
        };

        const response = await fetch(
            `https://${sub}.bamboohr.com/api/gateway.php/${sub}/v1/reports/custom?format=json`,
            {
                method: "POST",
                headers,
                body: JSON.stringify({
                    title: "Employee Directory",
                    fields: [
                        "id",
                        "displayName",
                        "jobTitle",
                        "department",
                        "division",
                        "location",
                        "hireDate",
                        "workEmail",
                        "reportsTo",
                        "customSkills"
                    ],
                    filters: [
                        {field: "employmentHistoryStatus", operator: "equals", value: "Active"},
                    ]
                }), 
            }
        );


        if (!response.ok) {
            const error = await response.text().catch(() => "");
            throw new Error(`BambooHR error: ${response.status} ${response.statusText}\n${error?.slice(0,200)}`);
        }

        const data = await response.json().catch(() => ({} as any));
        const raw = Array.isArray(data?.employees) ? data.employees : [];
        if (raw.length === 0) {
            throw new Error("No employees found");
        }

        const employees: Employee[] = raw.map((e: any) => ({
            id: e.id,
            name: e.displayName,
            title: e.jobTitle,
            department: e.department,
            location: e.location,
            supervisor: e.reportsTo,
            skills: parseSkills(e.customSkills),
          }));

        const wantSkills = parseSkills(skills.join(","));
        let ranked: Employee[] = employees;
        if (wantSkills.length > 0) {
            const scored: Array<Employee & { score: number }> = employees
                .map((e: Employee) => ({
                    ...e,
                    score: e.skills.reduce((acc: number, s: string) => acc + (wantSkills.includes(s) ? 1 : 0), 0),
                }));
            scored.sort((a, b) => b.score - a.score);
            ranked = scored.map(({ score, ...rest }) => rest);
            
            if (scored.every(e => (e.score ?? 0) === 0)) {
                ranked = employees;
            }
        }
        return { candidates: ranked.slice(0, limit) };
    },
});


