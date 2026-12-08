import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createLlmService } from "../src/services/llmService.js";

const SAMPLE_PAYLOAD = {
  resume_summary: "Candidate built REST APIs with React and Node.js.",
  job_title: "Junior Full Stack Developer",
  required_skills: ["react", "node.js", "docker"],
  matched_skills: ["react", "node.js"],
  skills_not_identified: ["docker"],
  related_skills: [],
  match_score: 72.4,
  match_band: "High",
  evidence: ["Built a React application connected to a Node.js API."],
};

describe("LLM recommendations service", () => {
  it("returns grounded fallback when API key is missing", async () => {
    const llm = createLlmService({
      llmProvider: "gemini",
      llmModel: "gemini-2.5-flash",
      llmApiKey: "",
      llmTimeoutMs: 5000,
    });

    const res = await llm.generateRecommendations(SAMPLE_PAYLOAD);
    assert.equal(res.llmStatus, "fallback");
    assert.match(res.recommendations.strongestMatchesSummary, /72\.4/);
    assert.match(res.recommendations.keyGapsSummary, /docker/);
  });

  it("falls back cleanly when external LLM returns malformed JSON", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "not valid json" }] } }],
      }),
    });

    try {
      const llm = createLlmService({
        llmProvider: "gemini",
        llmModel: "gemini-2.5-flash",
        llmApiKey: "fake-key",
        llmTimeoutMs: 5000,
      });
      const res = await llm.generateRecommendations(SAMPLE_PAYLOAD);
      assert.equal(res.llmStatus, "fallback");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("validates and accepts well-formed structured JSON from LLM", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    strongestMatchesSummary: "Strong React and Node.js overlap.",
                    keyGapsSummary: "Docker was not identified in the resume.",
                    resumeImprovements: ["Quantify API latency or throughput gains."],
                    learningSuggestions: ["Containerize an existing Node.js API with Docker."],
                    evidenceWarnings: [],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    try {
      const llm = createLlmService({
        llmProvider: "gemini",
        llmModel: "gemini-2.5-flash",
        llmApiKey: "fake-key",
        llmTimeoutMs: 5000,
      });
      const res = await llm.generateRecommendations(SAMPLE_PAYLOAD);
      assert.equal(res.llmStatus, "ok");
      assert.equal(res.recommendations.resumeImprovements.length, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("retries once on HTTP 429 and succeeds when retry returns valid JSON", async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return {
          ok: false,
          status: 429,
          text: async () => "rate limited",
        };
      }
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      strongestMatchesSummary: "Matched React and Node.js.",
                      keyGapsSummary: "Docker was not identified.",
                      resumeImprovements: ["Highlight Node.js API projects."],
                      learningSuggestions: ["Practice containerizing an Express API."],
                      evidenceWarnings: [],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    };

    try {
      const llm = createLlmService({
        nodeEnv: "test",
        llmProvider: "gemini",
        llmModel: "gemini-3.5-flash-lite",
        llmApiKey: "fake-key",
        llmTimeoutMs: 5000,
      });
      const res = await llm.generateRecommendations(SAMPLE_PAYLOAD);
      assert.equal(calls, 2);
      assert.equal(res.llmStatus, "ok");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
