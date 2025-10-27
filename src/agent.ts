import { generateText, stepCountIs } from "ai";
import { reasoningModel } from "./model.js";
import { toolRegistry } from "./tools/index.js";
import { systemPrompt } from "./system.js";
import { normalizeResponse } from "./lib/normalize.js";

type runOptions = {
    prompt: string;
    toolsEnabled?: boolean
};


export async function internalMobilityAgent(opts: runOptions) {
    const { prompt, toolsEnabled = true } = 
        typeof opts === "string" ? { prompt: opts, toolsEnabled: false } : opts;

    const tools = toolRegistry(toolsEnabled);

    const response = await generateText({
        model: reasoningModel,
        system: systemPrompt,
        ...(tools ? { tools } : {}),
        stopWhen: stepCountIs(3),
        maxOutputTokens: 512,
        maxRetries: 0,
        prepareStep: ({ stepNumber }) => {
            if (!tools) return { toolChoice: 'none' as const };
            if (stepNumber === 0) {
                return { toolChoice: { type: 'tool', toolName: 'hris_search' as const } };
            }
            if (stepNumber === 1) {
                return { toolChoice: { type: 'tool', toolName: 'ranker_score' as const } };
            }
            return { toolChoice: 'none' as const };
        },
        prompt: tools ? prompt : `${prompt}\n\nTool access disabled, base answer on job description and suggested actions only.`,
    });

    const { text, steps = [], toolCalls = [], toolResults = [] } = response as any;
    const toolCallCount = steps.reduce((n: number, s: any) => n + ((s.toolCalls?.length ?? 0)), 0);

    try {
        const normalized = normalizeResponse(text);
        return { ...normalized, toolCallCount, toolCalls, toolResults };
    } catch {
        // Graceful fallback when model didn't finish JSON before step cap
        const rankedFromTools: any[] = [];
        for (const t of (toolResults || [])) {
            if (t?.toolName === "ranker_score" && Array.isArray(t.output?.ranked)) {
                rankedFromTools.push(...t.output.ranked);
            }
        }

        if (rankedFromTools.length > 0) {
            const candidates = rankedFromTools.slice(0, 5).map((r: any) => ({
                id: String(r?.id ?? ""),
                name: String(r?.name ?? ""),
                title: String(r?.title ?? ""),
                department: String(r?.department ?? ""),
                confidence: Math.max(0, Math.min(1, Number(r?.confidence ?? 0))),
                reasons: Array.isArray(r?.reasons) && r.reasons.length > 0
                    ? r.reasons
                    : (Array.isArray(r?.rationale) ? r.rationale : []),
            }));

            return {
                mode: "tools_enabled",
                summary: "Shortlist generated from tool outputs.",
                candidates,
                next_steps: [],
                toolCallCount,
                toolCalls,
                toolResults,
            } as any;
        }

        return {
            mode: "no_tools_enabled",
            summary: String((text || "").slice(0, 500)),
            guidance: { criteria: [], suggested_data_sources: [] },
            toolCallCount,
            toolCalls,
            toolResults,
        } as any;
    }
}