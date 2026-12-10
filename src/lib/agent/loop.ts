// A small, dependency-free agent loop over Claude's tool-use API.
//
// Each turn: send the conversation + tool definitions to the model. If the model asks to use
// tools, run them, append the results, and go again. The run ends when a "terminal" tool
// (submit_case, submit_escalation, reject_report) is called, or after maxTurns.
import type { AgentEvent } from "../types";

export type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };

export interface LLMResponse {
  content: Block[];
  stop_reason: string | null;
}

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: "image/jpeg"; data: string } }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean }
  | Block;

export interface Msg {
  role: "user" | "assistant";
  content: ContentPart[];
}

export interface ToolSchema {
  name: string;
  description: string;
  input_schema: { type: "object"; properties: Record<string, unknown>; required?: string[] };
}

export interface LLMClient {
  readonly demo: boolean;
  create(params: { model: string; max_tokens: number; system: string; messages: Msg[]; tools: ToolSchema[] }): Promise<LLMResponse>;
}

export interface ToolOutcome {
  result: unknown; // sent back to the model as JSON
  summary: string; // shown to the user in the live trace
  terminal?: AgentEvent; // ends the run and is streamed to the browser
}

export interface ToolDef<C> extends ToolSchema {
  run(input: Record<string, unknown>, ctx: C): Promise<ToolOutcome>;
}

export interface RunOptions<C> {
  client: LLMClient;
  model: string;
  system: string;
  firstMessage: ContentPart[];
  tools: ToolDef<C>[];
  ctx: C;
  maxTurns?: number;
  finishHint: string; // what to tell the model if it stops without a terminal tool
}

export async function* runAgent<C>(o: RunOptions<C>): AsyncGenerator<AgentEvent> {
  const messages: Msg[] = [{ role: "user", content: o.firstMessage }];
  const schemas: ToolSchema[] = o.tools.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
  const byName = new Map(o.tools.map((t) => [t.name, t]));
  const maxTurns = o.maxTurns ?? 10;
  let nudged = false;

  for (let turn = 1; turn <= maxTurns; turn++) {
    let res: LLMResponse;
    try {
      res = await o.client.create({ model: o.model, max_tokens: 3000, system: o.system, messages, tools: schemas });
    } catch (e) {
      yield { type: "error", message: friendlyError(e) };
      return;
    }

    for (const b of res.content) if (b.type === "text" && b.text.trim()) yield { type: "thought", text: b.text.trim() };
    messages.push({ role: "assistant", content: res.content });

    const calls = res.content.filter((b): b is Extract<Block, { type: "tool_use" }> => b.type === "tool_use");
    if (calls.length === 0) {
      if (nudged) {
        yield { type: "error", message: "The agent stopped before finishing. Please try again." };
        return;
      }
      nudged = true;
      messages.push({ role: "user", content: [{ type: "text", text: o.finishHint }] });
      continue;
    }

    const results: ContentPart[] = [];
    for (const call of calls) {
      const tool = byName.get(call.name);
      if (!tool) {
        results.push({ type: "tool_result", tool_use_id: call.id, content: `Unknown tool ${call.name}`, is_error: true });
        continue;
      }
      try {
        const out = await tool.run(call.input ?? {}, o.ctx);
        yield { type: "tool", name: call.name, input: call.input ?? {}, summary: out.summary };
        if (out.terminal) {
          yield out.terminal;
          yield { type: "done", turns: turn, demo: o.client.demo };
          return;
        }
        results.push({ type: "tool_result", tool_use_id: call.id, content: JSON.stringify(out.result) });
      } catch (e) {
        // Validation problems go back to the model so it can correct itself.
        results.push({ type: "tool_result", tool_use_id: call.id, content: `Error: ${(e as Error).message}`, is_error: true });
        yield { type: "tool", name: call.name, input: call.input ?? {}, summary: `Retrying: ${(e as Error).message}` };
      }
    }
    messages.push({ role: "user", content: results });
  }
  yield { type: "error", message: "The agent took too many steps. Please try again with a clearer photo or note." };
}

function friendlyError(e: unknown): string {
  const err = e as { status?: number; message?: string };
  if (err.status === 401) return "The Anthropic API key is invalid. Check ANTHROPIC_API_KEY.";
  if (err.status === 429) return "Too many requests to Claude right now. Please wait a minute and try again.";
  if (err.status === 529 || err.status === 503) return "Claude is busy right now. Please try again shortly.";
  return `Could not reach Claude: ${err.message ?? "unknown error"}`;
}
