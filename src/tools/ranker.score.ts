import { z } from "zod";
import { tool } from "ai";

export const rankerScore = tool({
    description: "Score and rank employees vs a JD. Use after retrieving candidates. " +
    "Inputs: jdSkills[] (lowercase keywords), candidates[]. Output: ranked[]. " +
    "If jdSkills is empty or weak, still rank and note low confidence.",
    inputSchema: z.object({
        jdSkills: z.array(z.string()).default([]),
        candidates: z.array(z.object({
            id: z.string(),
            name: z.string(),
            title: z.string(),
            department: z.string(),
            location: z.string(),
            supervisor: z.string(),
            skills: z.array(z.string()).default([])
        })),
        topN: z.number().int().min(1).max(50).default(5)
    }),
    execute: async ({ jdSkills, candidates, topN }) => {
        // Always take up to top 5 candidates
        const N = Math.min(topN || 5, 5);

        console.log("here");

        // --- Normalize JD tokens (split phrases → words) ---
        const norm = (s: string) =>
            s.toLowerCase().replace(/[^a-z0-9\+\-#\.]+/g, " ").trim();

        const splitWords = (arr: string[]) =>
            Array.from(
                new Set(
                    arr.flatMap(t => norm(t).split(/\s+/)).filter(Boolean)
                )
            );

        const J_PHRASES = jdSkills.map(s => s.toLowerCase()).filter(Boolean);
        const J_WORDS = splitWords(jdSkills);
        const jdLen = Math.max(1, J_WORDS.length);

        const W = { title: 2.0, department: 1.5, skills: 1.0 };

        const toks = (s: string) => norm(s).split(/\s+/).filter(Boolean);

        // --- Scoring function (checks both phrase & word overlap) ---
        const scoreFn = (skills: string[], title?: string, department?: string) => {
            const skillWords = new Set(splitWords(skills));
            const titleWords = new Set(toks(title || ""));
            const deptWords = new Set(toks(department || ""));

            // Phrase matches (whole phrases)
            const phraseHitIn = (hay: string) =>
                J_PHRASES.some(p => p && hay.toLowerCase().includes(p));

            const titlePhraseHit = title ? Number(phraseHitIn(title)) : 0;
            const deptPhraseHit = department ? Number(phraseHitIn(department)) : 0;

            // Word overlaps
            const intersectCount = (A: Set<string>, B: Set<string>) =>
                [...A].reduce((n, x) => n + (B.has(x) ? 1 : 0), 0);

            const skillWordHits = intersectCount(skillWords, new Set(J_WORDS));
            const titleWordHits = intersectCount(titleWords, new Set(J_WORDS)) > 0 ? 1 : 0;
            const deptWordHits = intersectCount(deptWords, new Set(J_WORDS)) > 0 ? 1 : 0;

            const titleHit = Math.max(titlePhraseHit, titleWordHits);
            const deptHit = Math.max(deptPhraseHit, deptWordHits);

            const raw = (W.skills * skillWordHits) + (W.title * titleHit) + (W.department * deptHit);
            const maxRaw = (W.skills * J_WORDS.length) + W.title + W.department;
            const confidence = maxRaw > 0 ? raw / maxRaw : 0;

            return { raw, confidence, skillHits: skillWordHits, titleHit, deptHit };
        };

        // --- Score all candidates ---
        const augmented = candidates.map(c => {
            const s = scoreFn(c.skills ?? [], c.title, c.department);
            return { candidate: c, ...s };
        });

        // --- Sort once by raw score ---
        const sorted = augmented.sort((a, b) => b.raw - a.raw);

        // --- Batch-normalize confidence (relative to best candidate) ---
        const maxRawObserved = Math.max(1, sorted[0]?.raw ?? 1);

        // --- Convert to display objects with 0–1 confidence + rationale ---
        const rankedCandidates = sorted.map(({ candidate: c, raw, skillHits, titleHit, deptHit }) => {
            const confidence = Math.min(1, Math.max(0, raw / maxRawObserved));

            const reasons: string[] = [];
            reasons.push(`Skill overlap ${skillHits}/${jdLen}`);
            if (titleHit) reasons.push("Title keywords matched");
            if (deptHit) reasons.push("Department keywords matched");
            if (!skillHits && !titleHit && !deptHit) reasons.push("Limited direct overlap");

            return {
                id: c.id,
                name: c.name,
                title: c.title,
                department: c.department,
                confidence, // 0..1 (top candidate = 1.0)
                rationale: reasons.join(" • "),
            };
        });


        // ---- Display policy: up to 5 strong matches, else fewer ----
        const MAX_SHOW = Math.min(topN || 5, 5); // hard cap at 5
        const ABS_FLOOR = 0.30; // absolute minimum confidence
        const REL_FLOOR = 0.50; // >= 50% of top candidate this run

        const topConf = rankedCandidates[0]?.confidence ?? 0;
        const cutoff = Math.max(ABS_FLOOR, topConf * REL_FLOOR);

        const finalRanked = rankedCandidates
            .filter(r => r.confidence >= cutoff)
            .slice(0, MAX_SHOW);

        return { ranked: finalRanked.length ? finalRanked : rankedCandidates.slice(0, Math.min(3, MAX_SHOW)) };

    }
});