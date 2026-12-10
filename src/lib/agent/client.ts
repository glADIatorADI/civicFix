// Chooses the real Claude client (when ANTHROPIC_API_KEY is set) or the scripted demo client.
import Anthropic from "@anthropic-ai/sdk";
import { demoClient } from "./demo";
import type { Block, LLMClient } from "./loop";

export const MODEL = process.env.CIVICFIX_MODEL || "claude-sonnet-5-5";

export function isDemo(): boolean {
  return process.env.CIVICFIX_DEMO === "1" || !process.env.ANTHROPIC_API_KEY;
}

let real: LLMClient | null = null;

export function getClient(): LLMClient {
  if (isDemo()) return demoClient;
  if (!real) {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2 });
    real = {
      demo: false,
      async create({ model, max_tokens, system, messages, tools }) {
        const res = await anthropic.messages.create({
          model,
          max_tokens,
          // The system prompt and tool list are identical on every turn, so cache them.
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: messages as Anthropic.MessageParam[],
          tools: tools as Anthropic.Tool[],
        });
        const content: Block[] = [];
        for (const b of res.content) {
          if (b.type === "text") content.push({ type: "text", text: b.text });
          else if (b.type === "tool_use") content.push({ type: "tool_use", id: b.id, name: b.name, input: b.input as Record<string, unknown> });
        }
        return { content, stop_reason: res.stop_reason };
      },
    };
  }
  return real;
}
