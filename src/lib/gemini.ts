import { GoogleGenAI } from "@google/genai";

export interface AIPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string; // base64 string
  };
}

export interface GenerateAIOptions {
  thinkingBudget?: number;
  temperature?: number;
  timeoutMs?: number;
  responseMimeType?: string;
}

/**
 * Direct call to Google Gemini Generative Language REST API.
 * This runs natively in any browser (Firebase Hosting, Vercel, localhost)
 * or Node.js without requiring an intermediate backend proxy.
 */
async function callGeminiDirectRest(
  parts: (string | AIPart)[],
  systemInstruction?: string,
  preferredModel = "gemini-3-flash-preview",
  options?: GenerateAIOptions,
  apiKey?: string
): Promise<string> {
  const key = (
    apiKey ||
    (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_GEMINI_API_KEY) ||
    (typeof process !== "undefined" ? process.env?.VITE_GEMINI_API_KEY || process.env?.GEMINI_API_KEY : "") ||
    ""
  ).trim();

  if (!key) {
    throw new Error("Gemini API key is not configured. Please set VITE_GEMINI_API_KEY in your .env file.");
  }

  const contents = [
    {
      parts: parts.map((p) => {
        if (typeof p === "string") return { text: p };
        if (p.inlineData) {
          return {
            inlineData: {
              mimeType: p.inlineData.mimeType,
              data: p.inlineData.data,
            },
          };
        }
        return { text: p.text || "" };
      }),
    },
  ];

  const body: any = {
    contents,
    generationConfig: {
      temperature: options?.temperature !== undefined ? options.temperature : 0.2,
      maxOutputTokens: 16384,
    },
  };

  if (systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: systemInstruction }],
    };
  }

  if (options?.responseMimeType) {
    body.generationConfig.responseMimeType = options.responseMimeType;
  }

  // Multi-tier candidate list for instant failover if one model experiences 503 or quota limits
  const candidateModels = Array.from(new Set([
    preferredModel,
    "gemini-3-flash-preview",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
  ]));

  let lastError: any = null;
  const timeoutMs = options?.timeoutMs || 120000;

  for (const model of candidateModels) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(body),
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text && typeof text === "string" && text.trim().length > 0) {
          return text.trim();
        }
      } else {
        const errJson = await res.json().catch(() => ({}));
        const errMsg = errJson?.error?.message || `Status ${res.status}`;
        console.warn(`[Gemini Direct API] Model ${model} returned error:`, errMsg.slice(0, 80));
        lastError = new Error(errMsg);
      }
    } catch (err: any) {
      console.warn(`[Gemini Direct API] Model ${model} attempt failed:`, err?.message?.slice(0, 80));
      lastError = err;
    }
  }

  throw lastError || new Error("All Gemini models failed to generate content.");
}

export async function generateAIContentWithParts(
  parts: (string | AIPart)[],
  systemInstruction?: string,
  modelName = "gemini-3-flash-preview",
  options?: GenerateAIOptions
): Promise<string> {
  const normalizedParts = parts.map((p) =>
    typeof p === "string" ? { text: p } : p
  );

  // 1. Browser Execution Environment
  if (typeof window !== "undefined") {
    const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

    // On localhost, attempt local server proxy first if running
    if (isLocalhost) {
      const controller = new AbortController();
      const timeoutDuration = (options?.timeoutMs || 120000) + 15000;
      const timeoutId = setTimeout(() => {
        try {
          controller.abort(new DOMException("Timeout", "TimeoutError"));
        } catch {
          controller.abort();
        }
      }, timeoutDuration);

      try {
        const serverRes = await fetch("/api/gemini/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            parts: normalizedParts,
            systemInstruction,
            modelName,
            thinkingBudget: options?.thinkingBudget !== undefined ? options.thinkingBudget : 0,
            temperature: options?.temperature,
            timeoutMs: options?.timeoutMs || 120000,
            responseMimeType: options?.responseMimeType,
          }),
        });
        clearTimeout(timeoutId);

        const contentType = serverRes.headers.get("content-type") || "";
        // Only parse if proxy actually returned JSON (and not an HTML 404/rewrite page)
        if (serverRes.ok && contentType.includes("application/json")) {
          const data = await serverRes.json();
          if (data?.text && typeof data.text === "string" && data.text.trim().length > 0) {
            return data.text.trim();
          }
        }
      } catch (proxyErr) {
        clearTimeout(timeoutId);
        console.warn("[Gemini Proxy] Local proxy bypassed, using direct Google REST API:", proxyErr);
      }
    }

    // Direct Google Gemini REST API (Production Firebase Hosting & Localhost Fallback)
    const clientKey = (
      (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_GEMINI_API_KEY) ||
      (typeof process !== "undefined" ? process.env?.VITE_GEMINI_API_KEY || process.env?.GEMINI_API_KEY : "") ||
      ""
    ).trim();

    return await callGeminiDirectRest(normalizedParts, systemInstruction, modelName, options, clientKey);
  }

  // 2. Standalone Server-Side / Test Environment Fallback (Node.js)
  const envKey = (
    (typeof process !== "undefined"
      ? process.env?.GEMINI_API_KEY || process.env?.VITE_GEMINI_API_KEY
      : undefined) || ""
  ).trim();

  return await callGeminiDirectRest(normalizedParts, systemInstruction, modelName, options, envKey);
}

export async function generateAIContent(
  prompt: string,
  systemInstruction?: string,
  modelName = "gemini-3-flash-preview"
): Promise<string> {
  return generateAIContentWithParts([{ text: prompt }], systemInstruction, modelName);
}
