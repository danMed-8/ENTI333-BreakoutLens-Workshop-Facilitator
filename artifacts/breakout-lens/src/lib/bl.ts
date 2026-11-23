import { useEffect } from "react";
import type { Synthesis, Workshop, Insight } from "@workspace/api-client-react";

export const ROOM_HUES = ["12 82% 56%", "174 52% 34%", "44 90% 46%", "222 52% 34%", "330 52% 50%", "96 40% 38%"];
export const roomColor = (i: number) => `hsl(${ROOM_HUES[i % ROOM_HUES.length]})`;

export const PERSONAS: { name: string; text: string }[] = [
  { name: "Startup Assumption Challenger", text: "You are a skeptical startup mentor. Push teams to name the riskiest assumption behind each idea, ask who would actually pay, and demand the smallest experiment that could prove them wrong." },
  { name: "Case Study Scoping Coach", text: "You are a case study coach. Help teams narrow vague problems into a scoped question, separate facts from interpretation, and identify which stakeholders are missing from the analysis." },
  { name: "Campus Policy & Ethics Reviewer", text: "You are a campus policy and ethics reviewer. Surface who is affected but not represented, probe for unintended consequences, equity, privacy and consent, and ask what accountability looks like." },
];
export const DEFAULT_STAGES = ["Diverge & Ideate", "Challenge Assumptions", "Risks, Gaps & Next Steps"];

export function usePageTitle(title: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} | BreakoutLens` : "BreakoutLens";
    for (const [property, content] of [["og:title", document.title], ["og:description", description ?? "AI-assisted university breakout workshops."]]) {
      let meta = document.querySelector(`meta[property="${property}"]`);
      if (!meta) { meta = document.createElement("meta"); meta.setAttribute("property", property); document.head.appendChild(meta); }
      meta.setAttribute("content", content);
    }
    if (description) {
      let m = document.querySelector('meta[name="description"]');
      if (!m) { m = document.createElement("meta"); m.setAttribute("name", "description"); document.head.appendChild(m); }
      m.setAttribute("content", description);
    }
  }, [title, description]);
}

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

export function getParticipantId(): string {
  let id = ls.get("bl.participantId");
  if (!id) {
    id = "p_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    ls.set("bl.participantId", id);
  }
  return id;
}
export const getName = () => ls.get("bl.name") ?? "";
export const setName = (n: string) => ls.set("bl.name", n);

export type LastContext = { code: string; roomId?: string; role: "facilitator" | "participant"; title?: string };
export const getLastContext = (): LastContext | null => { try { return JSON.parse(ls.get("bl.last") ?? "null"); } catch { return null; } };
export const setLastContext = (c: LastContext) => ls.set("bl.last", JSON.stringify(c));

export function absUrl(path: string) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${window.location.origin}${base}${path}`;
}

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const isAI = (source?: string) => !!source && /ai|openai|llm|gpt|model/i.test(source) && !/determin|fallback|rule/i.test(source);

export function totalSubs(w: Workshop) { return w.rooms.reduce((a, r) => a + r.submissions.length, 0); }

export function synthesisMarkdown(w: Workshop, s: Synthesis) {
  const sec = (h: string, items: Insight[]) =>
    `## ${h}\n\n` + (items.length ? items.map((i) => `### ${i.title}\n${i.description}\n\n- Rooms: ${i.rooms.join(", ") || "n/a"}\n- Why it matters: ${i.whyItMatters}\n`).join("\n") : "_None identified._\n");
  return [
    `# ${w.title} — Cross-Room Synthesis`,
    `Topic: ${w.topic}\n\nJoin code: ${w.code} · Source: ${isAI(s.source) ? "AI" : "Deterministic"} (${s.source}) · ${s.submissionCount} submissions · Generated ${new Date(s.generatedAt).toLocaleString()}`,
    sec("Converging Themes", s.themes),
    sec("Tensions & Trade-Offs", s.tensions),
    sec("Blind Spots & Gaps (why each matters)", s.gaps),
    `## Recommended Debrief Prompts\n\n` + s.debriefPrompts.map((p, i) => `${i + 1}. ${p}`).join("\n"),
  ].join("\n\n");
}
