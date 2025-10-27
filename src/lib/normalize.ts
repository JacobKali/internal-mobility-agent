export type ToolsMode = "tools_enabled" | "no_tools_enabled";

export type Connected = {
    mode: "tools_enabled";
    summary: string;
    candidates: Array<{ 
        id: string; 
        name: string; 
        title: string; 
        department: string; 
        confidence: number; 
        reasons: string[]; 
    }>; 
    next_steps: string[];
}

export type Disconnected = {
    mode: "no_tools_enabled";
    summary: string;
    guidance: {
        criteria: string[];
        suggested_data_sources: string[];
    };
}

export type NormalizedResponse = Connected | Disconnected;

export function normalizeResponse(response: string): NormalizedResponse {
    const parseSafe = (s: string) => {
      try { return JSON.parse(s); } catch { return null; }
    };
  
    let payload: any = parseSafe(response);
  
    if (!payload) {
      const m = response.match(/```json\s*([\s\S]*?)```/i);
      if (m?.[1]) payload = parseSafe(m[1]);
    }
  
    if (!payload) {
      const a = response.indexOf("{");
      const b = response.lastIndexOf("}");
      if (a !== -1 && b > a) payload = parseSafe(response.slice(a, b + 1));
    }
  
    if (!payload) throw new Error("Invalid JSON response");
  
    const mode: ToolsMode = payload?.mode === "tools_enabled" ? "tools_enabled" : "no_tools_enabled";
  
    if (mode === "no_tools_enabled") {
      return {
        mode,
        summary: String(payload?.summary ?? ""),
        guidance: {
          criteria: Array.isArray(payload?.guidance?.criteria) ? payload.guidance.criteria.slice(0, 6) : [],
          suggested_data_sources: Array.isArray(payload?.guidance?.suggested_data_sources) ? payload.guidance.suggested_data_sources.slice(0, 3) : [],
        },
      };
    }
  
    const candidates = Array.isArray(payload?.candidates) ? payload.candidates.slice(0, 5) : [];
    return {
      mode,
      summary: String(payload?.summary ?? ""),
      candidates: candidates.map((c: any) => ({
        id: String(c?.id ?? ""),
        name: String(c?.name ?? ""),
        title: String(c?.title ?? ""),
        department: String(c?.department ?? ""),
        confidence: Math.max(0, Math.min(1, Number(c?.confidence ?? 0))),
        reasons: Array.isArray(c?.reasons) ? c.reasons.slice(0, 3).map(String) : [],
      })),
      next_steps: Array.isArray(payload?.next_steps) ? payload.next_steps.map(String) : [],
    };
}
  