import "server-only";
import { dayKey } from "@rentevent/core";
import { env } from "../env";
import type { AppContext } from "@/server/context";
import { runTool, toolDefinitionsFor } from "@/server/ai/tools";

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type AssistantReply = { text: string; links: { label: string; href: string }[]; toolCalls: { name: string; input: unknown; error?: string }[]; provider: "anthropic" | "simulado" };

const API_URL = `${env.anthropicBaseUrl}/v1/messages`;
const API_VERSION = "2026-10-21";
/** Models that accept the server-side refusal fallback parameter. */
const FALLBACK_MODELS = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);
const MAX_TOOL_ROUNDS = 8;

function systemPrompt(ctx: AppContext) {
  const today = dayKey(Date.now());
  return [
    `Eres el asistente de ${ctx.tenantName}, una empresa de alquiler y montaje de carpas para eventos, dentro de la aplicación Rentevent.`,
    `Hoy es ${today} (zona horaria Europe/Madrid). Responde siempre en español, de forma breve y concreta.`,
    "Usa las herramientas para cualquier dato de stock, personal, pedidos o facturación: no inventes cifras. Convierte las fechas que diga el usuario a YYYY-MM-DD; si no da año, usa el próximo que corresponda.",
    "Las carpas se definen por familia (ancho y pata alta o baja) y largo en módulos de 5 m; las cerchas son el material crítico.",
    "Solo crea pedidos cuando el usuario lo pida expresamente; se crean como borrador y no reservan material.",
    "Puedes enlazar registros con enlaces markdown relativos como [Pedido 262041](/app/pedidos/<id>) usando los enlaces que devuelven las herramientas.",
  ].join("\n");
}

type ContentBlock = { type: string; text?: string; id?: string; name?: string; input?: unknown; [k: string]: unknown };
export type ApiResponse = { content: ContentBlock[]; stop_reason: string | null; stop_details?: { category?: string | null } | null; model?: string };

/** HTTP error from the Messages API; `status` 0 means the request never got an answer (network, timeout). */
export class ClaudeApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter: number | null = null,
  ) {
    super(message);
  }
}

async function callApi(apiKey: string, body: Record<string, unknown>, fallback: boolean, timeoutMs = 120_000): Promise<ApiResponse> {
  let res: Response;
  try {
    res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": API_VERSION,
      ...(fallback ? { "anthropic-beta": "server-side-fallback-2026-07-01" } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new ClaudeApiError(`Claude API sin respuesta: ${e instanceof Error ? e.message : String(e)}`, 0);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const ra = Number(res.headers.get("retry-after"));
    throw new ClaudeApiError(`Claude API ${res.status}: ${detail.slice(0, 300)}`, res.status, Number.isFinite(ra) && ra > 0 ? ra : null);
  }
  return (await res.json()) as ApiResponse;
}

/**
 * One Messages API request for single-shot tasks (document reading…), with the refusal
 * fallback where the model supports it and retries on rate limits, overload, server
 * errors and network failures (not on 4xx request errors, which would fail again).
 */
export async function claudeRequest(apiKey: string, body: Record<string, unknown> & { model: string }, opts: { timeoutMs?: number; retries?: number } = {}): Promise<ApiResponse> {
  const fallback = FALLBACK_MODELS.has(body.model);
  const retries = opts.retries ?? 2;
  for (let attempt = 0; ; attempt++) {
    try {
      return await callApi(apiKey, { ...body, ...(fallback ? { fallbacks: "default" } : {}) }, fallback, opts.timeoutMs);
    } catch (e) {
      const retryable = e instanceof ClaudeApiError && (e.status === 0 || e.status === 408 || e.status === 409 || e.status === 429 || e.status >= 500);
      if (!retryable || attempt >= retries) throw e;
      const wait = Math.min(20, (e as ClaudeApiError).retryAfter ?? 2 * 3 ** attempt);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
  }
}

/**
 * Checks that an API key is accepted, without spending tokens (lists one model).
 * "invalid": rejected; "forbidden": valid but without permission; "unreachable": no answer.
 */
export async function checkApiKey(apiKey: string): Promise<"ok" | "invalid" | "forbidden" | "unreachable"> {
  try {
    const res = await fetch(`${env.anthropicBaseUrl}/v1/models?limit=1`, { headers: { "x-api-key": apiKey, "anthropic-version": API_VERSION }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) return "ok";
    if (res.status === 401) return "invalid";
    if (res.status === 403) return "forbidden";
    return "unreachable";
  } catch {
    return "unreachable";
  }
}

/** Manual Messages API tool-use loop with plain fetch. */
async function runAnthropic(apiKey: string, ctx: AppContext, history: ChatTurn[], userText: string): Promise<AssistantReply> {
  const model = env.aiModel;
  const fallback = FALLBACK_MODELS.has(model);
  const messages: { role: "user" | "assistant"; content: unknown }[] = [...history.map((h) => ({ role: h.role, content: h.content })), { role: "user", content: userText }];
  const links: AssistantReply["links"] = [];
  const toolCalls: AssistantReply["toolCalls"] = [];
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await callApi(
      apiKey,
      {
        model,
        max_tokens: 16000,
        system: systemPrompt(ctx),
        tools: toolDefinitionsFor(ctx.role),
        tool_choice: { type: "auto" },
        output_config: { effort: "medium" },
        messages,
        ...(fallback ? { fallbacks: "default" } : {}),
      },
      fallback,
    );
    if (response.stop_reason === "refusal") {
      return { text: "No puedo ayudarte con esa petición. Prueba a reformularla sobre carpas, stock, personal, pedidos o facturación.", links, toolCalls, provider: "anthropic" };
    }
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("\n")
      .trim();
    if (response.stop_reason === "tool_use") {
      // keep the assistant turn exactly as returned (incl. thinking blocks)
      messages.push({ role: "assistant", content: response.content });
      const uses = response.content.filter((b) => b.type === "tool_use");
      const results = await Promise.all(
        uses.map(async (u) => {
          try {
            const r = await runTool(ctx, u.name!, u.input);
            toolCalls.push({ name: u.name!, input: u.input });
            links.push(...(r.links ?? []));
            return { type: "tool_result", tool_use_id: u.id!, content: JSON.stringify({ resumen: r.text, datos: r.data ?? null, enlaces: r.links ?? [] }) };
          } catch (e) {
            toolCalls.push({ name: u.name!, input: u.input, error: String(e) });
            return { type: "tool_result", tool_use_id: u.id!, content: e instanceof Error ? e.message : String(e), is_error: true };
          }
        }),
      );
      // all tool results go back in a single user message
      messages.push({ role: "user", content: results });
      continue;
    }
    if (response.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: response.content });
      continue;
    }
    const suffix = response.stop_reason === "max_tokens" ? "\n\n(Respuesta cortada por longitud.)" : "";
    return { text: (text || "Hecho.") + suffix, links: dedupe(links), toolCalls, provider: "anthropic" };
  }
  return { text: "He necesitado demasiados pasos para responder. Prueba con una pregunta más concreta.", links: dedupe(links), toolCalls, provider: "anthropic" };
}

const dedupe = (l: AssistantReply["links"]) => l.filter((x, i) => l.findIndex((y) => y.href === x.href) === i);

/** What the user reads when the request fails: the cause when it is on their side (key, credit), otherwise "try again". */
function failureText(e: unknown, own: boolean): string {
  const st = e instanceof ClaudeApiError ? e.status : -1;
  const where = "[Configuración › Inteligencia artificial](/app/configuracion/ia)";
  if (own && st === 401) return `No he podido responder: la clave de IA de tu empresa no es válida o se ha revocado. Revísala en ${where}.`;
  if (own && st === 403) return `No he podido responder: la clave de IA de tu empresa no tiene permiso para usar el modelo. Revísala en tu cuenta de Anthropic.`;
  if (own && st === 400 && e instanceof Error && /credit|balance|billing/i.test(e.message)) return "No he podido responder: tu cuenta de Anthropic no tiene saldo. Añade crédito en console.anthropic.com (Billing) y vuelve a preguntar.";
  if (st === 0 || st === 429 || st >= 500) return "El servicio de IA está saturado en este momento. Vuelve a preguntar en un minuto.";
  return "No he podido responder. Vuelve a intentarlo en un momento.";
}

/** `ai`: the company's own key or the platform's (see aiKeyFor). */
export async function runAssistant(ctx: AppContext, history: ChatTurn[], userText: string, ai: { key: string; source: "empresa" | "plataforma" }): Promise<AssistantReply> {
  try {
    return await runAnthropic(ai.key, ctx, history.slice(-20), userText);
  } catch (e) {
    console.error(e);
    return { text: failureText(e, ai.source === "empresa"), links: [], toolCalls: [], provider: "anthropic" };
  }
}
