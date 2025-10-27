import { createOpenAI } from "@ai-sdk/openai";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const { OPENAI_API_KEY } = z
    .object({ OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY is required") })
    .parse(process.env);

export const openai = createOpenAI({
    apiKey: OPENAI_API_KEY
});

export const reasoningModel = openai("gpt-4o-mini");