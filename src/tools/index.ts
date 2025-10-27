import { searchBamboo } from "./hris.search.js";
import { rankerScore } from "./ranker.score.js";

export function toolRegistry(enabled: boolean) {
    if (!enabled) return undefined;
    const tools = {
        "hris_search": searchBamboo,
        "ranker_score": rankerScore,
    }; 
    
    return tools;
}