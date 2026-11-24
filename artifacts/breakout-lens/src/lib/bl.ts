import { useEffect } from "react";
import type { Synthesis, Workshop, Insight, EvidenceRef, Submission, LensFindingCategory, WorkshopPlaybook, WorkshopInputReportFormat, Room, OutputFormat, SavedOutput, OutputDocument, BrainstormFlowchart } from "@workspace/api-client-react";

export const ROOM_HUES = ["12 82% 56%", "174 52% 34%", "44 90% 46%", "222 52% 34%", "330 52% 50%", "96 40% 38%"];
export const roomColor = (i: number) => `hsl(${ROOM_HUES[i % ROOM_HUES.length]})`;

export const PERSONAS: { name: string; text: string }[] = [
  { name: "Startup Assumption Challenger", text: "You are a skeptical startup mentor. Push teams to name the riskiest assumption behind each idea, ask who would actually pay, and demand the smallest experiment that could prove them wrong." },
  { name: "Case Study Scoping Coach", text: "You are a case study coach. Help teams narrow vague problems into a scoped question, separate facts from interpretation, and identify which stakeholders are missing from the analysis." },
  { name: "Campus Policy & Ethics Reviewer", text: "You are a campus policy and ethics reviewer. Surface who is affected but not represented, probe for unintended consequences, equity, privacy and consent, and ask what accountability looks like." },
];
export const GENERAL_PERSONA = "You are an expert-informed workshop coach (not a certified professional). Draw on well-established practice relevant to the topic, separate what the room knows from what it assumes, name perspectives that are missing, and offer one or two sharp questions that move the conversation forward. Be brief, warm and specific.";
export const REPORT_FORMATS: { id: WorkshopInputReportFormat; label: string; hint: string }[] = [
  { id: "auto", label: "Let AI choose", hint: "Picks the best shape from your topic and goal." },
  { id: "brainstorm", label: "Ideas & themes", hint: "Clusters of ideas, standouts and open threads." },
  { id: "decision", label: "Decision", hint: "Options, trade-offs and a recommended direction." },
  { id: "research", label: "Research findings", hint: "What was learned, how sure, and what is unknown." },
  { id: "action-plan", label: "Action plan", hint: "Concrete steps with proposed owners and timing." },
  { id: "validation-brief", label: "Validation brief", hint: "Assumptions, evidence and tests for a new venture." },
];
export const formatLabel = (f?: string) => REPORT_FORMATS.find((x) => x.id === f)?.label ?? "Summary";
export const isVoice = (s?: Pick<Submission, "source">) => !!s && s.source === "voice";
export const LISTENING_FRESH_MS = 45000;
export const micLiveElsewhere = (r: Room) => !!r.listening && r.listening.status === "listening" && Date.now() - new Date(r.listening.lastSeenAt).getTime() < LISTENING_FRESH_MS;
export const TOPIC_EXAMPLES = [
  "How should our team plan the spring volunteer weekend?",
  "What did we learn from last quarter's customer support backlog?",
  "Which of three neighbourhood park designs should we recommend to the council?",
  "Reading group: what is the central argument of chapter four, and do we buy it?",
];
export const DEFAULT_STAGES = ["Diverge & Ideate", "Challenge Assumptions", "Risks, Gaps & Next Steps"];

export function usePageTitle(title: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} | BreakoutLens` : "BreakoutLens";
    for (const [property, content] of [["og:title", document.title], ["og:description", description ?? "A calm workshop companion that listens to each room, coaches on request and summarises across rooms."]]) {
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

export type PlaybookId = WorkshopPlaybook;
export const PLAYBOOKS: { id: PlaybookId; name: string; blurb: string; stages: string[]; guidance: string[]; persona: string; topicHint: string; criteriaHint: string }[] = [
  {
    id: "venture-validation", name: "Venture validation", blurb: "Accelerator teams pressure-test a startup idea and leave with experiments.",
    stages: ["Frame the opportunity", "Challenge the assumptions", "Design the validation"],
    guidance: ["Who has the problem, how often, and what do they do today?", "Name the riskiest assumption and the evidence you actually have for it.", "Propose the smallest test that could prove you wrong, with an owner and a metric."],
    persona: "You are an experienced venture mentor who has seen hundreds of early-stage pitches. Push teams to separate evidence from belief, name the riskiest assumption, ask who would actually pay and why now, and demand the smallest experiment that could prove them wrong.",
    topicHint: "A campus-to-clinic referral app for student mental health: is this a venture or a feature?", criteriaHint: "Each team names one falsifiable assumption and a two-week test with a pass/fail metric.",
  },
  {
    id: "case-analysis", name: "Case analysis", blurb: "Teams scope a case, separate facts from interpretation, and defend a recommendation.",
    stages: ["Scope the case question", "Separate evidence from interpretation", "Recommend and defend"],
    guidance: ["What is the decision the protagonist actually faces?", "Which claims are facts from the case, and which are your reading of them?", "Make a recommendation and name the strongest argument against it."],
    persona: "You are a case-method instructor. Help teams narrow the case to a decision, insist they cite the case material for factual claims, surface missing stakeholders, and make them defend a recommendation against its best counter-argument.",
    topicHint: "Should the regional hospital network outsource its night-time triage line?", criteriaHint: "A scoped decision question, three evidence-backed claims, and a defended recommendation.",
  },
  {
    id: "open-workshop", name: "Open workshop", blurb: "A flexible diverge-challenge-converge structure for any topic.",
    stages: ["Diverge & ideate", "Challenge assumptions", "Risks, gaps & next steps"],
    guidance: ["Generate widely. Quantity first, judgement later.", "Pick the idea you like most and attack its weakest assumption.", "Name owners, risks and what success would look like."],
    persona: "You are a thoughtful workshop facilitator. Encourage breadth early, then push teams to question assumptions, name who is affected but absent, and leave with concrete next steps.",
    topicHint: "How might we cut late-night walking time between the library and residence halls?", criteriaHint: "Each room leaves with one owned next step and a named risk.",
  },
];
export const playbookOf = (w: Pick<Workshop, "playbook">) => PLAYBOOKS.find((p) => p.id === w.playbook) ?? null;
export const stageGuidance = (w: Pick<Workshop, "playbook" | "currentStage">) => {
  const p = playbookOf(w) ?? PLAYBOOKS[2];
  return p.guidance[Math.min(w.currentStage, p.guidance.length - 1)];
};

export const CATEGORY: Record<LensFindingCategory, { label: string; hint: string; color: string }> = {
  "not-discussed": { label: "Candidate gap", hint: "Not raised in any room yet. A possible blind spot, not a confirmed one.", color: "38 92% 44%" },
  unsupported: { label: "Unsupported claim", hint: "Stated as fact in a room without evidence offered.", color: "12 82% 52%" },
  tension: { label: "Cross-room tension", hint: "Rooms hold positions that cannot both be true.", color: "330 55% 46%" },
  "out-of-scope": { label: "Out of scope", hint: "Discussion drifting beyond the brief or success criteria.", color: "222 20% 46%" },
};

export const isSimulated = (s?: Pick<Submission, "source" | "demoRound">) => !!s && (s.demoRound != null || /demo|simul|persona|synthetic/i.test(s.source ?? ""));
export const subAnchor = (id: string) => `submission-${id}`;
export const subPath = (code: string, roomId: string, subId: string) => `/workshops/${code}/rooms/${roomId}#${subAnchor(subId)}`;

export function findSubmission(w: Workshop, submissionId: string) {
  for (let i = 0; i < w.rooms.length; i++) {
    const s = w.rooms[i].submissions.find((x) => x.id === submissionId);
    if (s) return { room: w.rooms[i], roomIndex: i, submission: s };
  }
  return null;
}
export const roomName = (w: Workshop, id: string) => w.rooms.find((r) => r.id === id)?.name ?? id;
export const roomIndex = (w: Workshop, id: string) => Math.max(0, w.rooms.findIndex((r) => r.id === id));
export const responsesFor = (w: Workshop, interventionId: string) => w.rooms.flatMap((r) => r.submissions.filter((s) => s.interventionId === interventionId).map((s) => ({ room: r, submission: s })));

export function lensFreshness(w: Workshop) {
  const scan = w.lensScan;
  if (!scan) return { state: "none" as const, newSubs: 0 };
  const total = totalSubs(w);
  const t = scan.generatedAt;
  const ivChanged = (w.interventions ?? []).some((i) => i.createdAt > t || (!!i.reviewedAt && i.reviewedAt > t));
  const fresh = scan.submissionCount === total && scan.stage === w.currentStage && !ivChanged;
  return { state: fresh ? ("fresh" as const) : ("stale" as const), newSubs: total - scan.submissionCount, stageChanged: scan.stage !== w.currentStage, ivChanged };
}

export function synthesisMarkdown(w: Workshop, s: Synthesis) {
  const cited = new Map<string, EvidenceRef>();
  const ev = (refs?: EvidenceRef[]) => {
    if (!refs?.length) return "";
    refs.forEach((r) => cited.set(r.submissionId, r));
    return "\n" + refs.map((r) => `  - [S:${r.submissionId}] ${roomName(w, r.roomId)}: "${r.quote}"`).join("\n");
  };
  const sec = (h: string, items: Insight[]) =>
    `## ${h}\n\n` + (items.length ? items.map((i) => `### ${i.title}\n${i.description}\n\n- Rooms: ${i.rooms.join(", ") || "n/a"}\n- Why it matters: ${i.whyItMatters}${i.evidence?.length ? `\n- Evidence:${ev(i.evidence)}` : ""}\n`).join("\n") : "_None identified._\n");
  const b = s.validationBrief;
  const out: string[] = [
    `# ${w.title} — ${s.report?.title ?? (s.validationBrief ? "Validation brief" : "Cross-room summary")}`,
    `Topic: ${w.topic}\n\nFormat: ${s.report ? formatLabel(s.report.format) : s.validationBrief ? "Validation brief" : "Summary"} · Join code: ${w.code} · Source: ${isAI(s.source) ? "AI" : "Deterministic"} (${s.source}) · ${s.submissionCount} submissions · Generated ${new Date(s.generatedAt).toLocaleString()}`,
  ];
  if (w.successCriteria) out.push(`## Goal (organizer)\n\n${w.successCriteria}`);
  if (w.context) out.push(`## Workshop context (organizer-provided, unverified)\n\n${w.context.split("\n").map((l) => `> ${l}`).join("\n")}`);
  const rp = s.report;
  if (rp) {
    out.push(`## Summary\n\n${rp.executiveSummary}`);
    rp.sections.forEach((sec2) => out.push(`## ${sec2.heading}\n\n${sec2.body}${sec2.evidence.length ? `\n\nEvidence:${ev(sec2.evidence)}` : ""}`));
    out.push(`## Next steps\n\n_Owners are proposed, not agreed, unless the room said otherwise._\n\n` + (rp.nextSteps.length ? rp.nextSteps.map((n, i) => `${i + 1}. ${n.action}\n   - Proposed owner: ${n.owner}\n   - Timeframe: ${n.timeframe}${n.evidence.length ? `\n   - Evidence:${ev(n.evidence)}` : ""}`).join("\n") : "_No next steps proposed._"));
  } else if (b) {
    out.push(`## Executive summary\n\n${b.executiveSummary}`);
    out.push(`## Evidence assessment\n\n${b.evidenceAssessment}`);
    out.push(`## Proposed validation experiments\n\n_Owners are proposed roles, not confirmed assignments._\n\n` + (b.experiments.length ? b.experiments.map((x, i) => `### ${i + 1}. ${x.title}\n- Hypothesis: ${x.hypothesis}\n- Method: ${x.method}\n- Proposed owner: ${x.owner}\n- Timeframe: ${x.timeframe}\n- Success metric: ${x.successMetric}\n- Risk: ${x.risk}${x.evidence.length ? `\n- Evidence:${ev(x.evidence)}` : ""}`).join("\n\n") : "_No experiments proposed._"));
    if (b.shifts.length) out.push(`## How proposals shifted\n\n` + b.shifts.map((sh) => {
      const before = findSubmission(w, sh.beforeSubmissionId)?.submission; const after = findSubmission(w, sh.afterSubmissionId)?.submission;
      [sh.beforeSubmissionId, sh.afterSubmissionId].forEach((id) => { if (!cited.has(id)) cited.set(id, { submissionId: id, roomId: sh.roomId, quote: "" }); });
      const iv = sh.interventionId ? w.interventions?.find((x) => x.id === sh.interventionId) : undefined;
      return `### ${roomName(w, sh.roomId)}\n${sh.description}\n\n- Before [S:${sh.beforeSubmissionId}]: ${before ? `"${before.content}"` : "(source not found)"}\n- After [S:${sh.afterSubmissionId}]: ${after ? `"${after.content}"` : "(source not found)"}${iv ? `\n- Prompted by targeted question: "${iv.question}"` : ""}`;
    }).join("\n\n"));
  }
  const ivs = w.interventions ?? [];
  if (ivs.length) out.push(`## Targeted questions & facilitator follow-through\n\n_Statuses are facilitator assessments, not AI verification._\n\n` + ivs.map((iv) => {
    const rs = responsesFor(w, iv.id);
    rs.forEach(({ room, submission }) => { if (!cited.has(submission.id)) cited.set(submission.id, { submissionId: submission.id, roomId: room.id, quote: "" }); });
    return `### ${iv.title}\n- Question: ${iv.question}\n- Rationale: ${iv.rationale}\n- Sent to: ${iv.roomIds.map((r) => roomName(w, r)).join(", ")} (stage ${iv.stage + 1})\n- Status: ${iv.status === "open" ? "Open — not yet assessed" : `Facilitator assessed: ${iv.status}`}${iv.reviewNote ? `\n- Facilitator note: ${iv.reviewNote}` : ""}\n- Replies (${rs.length}):${rs.length ? "\n" + rs.map(({ room, submission }) => `  - [S:${submission.id}] ${room.name}, ${submission.contributor || "Anonymous"}${isSimulated(submission) ? " (simulated)" : ""}: "${submission.content}"`).join("\n") : " none"}`;
  }).join("\n\n"));
  out.push(sec("Converging Themes", s.themes), sec("Tensions & Trade-Offs", s.tensions), sec("Blind Spots & Gaps (why each matters)", s.gaps));
  out.push(`## Recommended Debrief Prompts\n\n` + s.debriefPrompts.map((p, i) => `${i + 1}. ${p}`).join("\n"));
  out.push(`## Coverage\n\n| Room | ${w.stages.map((st, i) => `S${i + 1} ${st}`).join(" | ")} |\n|---|${w.stages.map(() => "---").join("|")}|\n` + w.rooms.map((r) => `| ${r.name} | ${w.stages.map((_, i) => r.submissions.filter((x) => x.stage === i).length).join(" | ")} |`).join("\n"));
  const sim = w.rooms.reduce((a, r) => a + r.submissions.filter(isSimulated).length, 0);
  const lims = [...(rp ? rp.limitations : b?.limitations ?? [])];
  if (sim) lims.push(`${sim} contribution(s) came from simulated AI teammates, not real participants.`);
  if (w.context) lims.push("Workshop context was pasted by the organizer and has not been independently verified.");
  if (lims.length) out.push(`## Limitations\n\n` + lims.map((l) => `- ${l}`).join("\n"));
  if (cited.size) out.push(`## Sources\n\n` + [...cited.values()].map((r) => {
    const f = findSubmission(w, r.submissionId);
    const sub = f?.submission;
    return `- **S:${r.submissionId}** — ${f ? f.room.name : roomName(w, r.roomId)}${sub ? `, stage ${sub.stage + 1}, ${sub.contributor || "Anonymous"}${isSimulated(sub) ? " (simulated)" : ""}` : ""} — ${absUrl(subPath(w.code, f?.room.id ?? r.roomId, r.submissionId))}${sub ? `\n  > ${sub.content.replace(/\n/g, " ")}` : ""}`;
  }).join("\n"));
  return out.join("\n\n");
}

/* ---------- Saved outputs, export and flowchart helpers ---------- */
export const OUTPUT_FORMATS: { id: OutputFormat; label: string; hint: string }[] = [
  { id: "adaptive", label: "Adaptive", hint: "Shaped to what this session was for." },
  { id: "standard", label: "Standard Workshop & Gap Summary", hint: "Themes, tensions, gaps and debrief prompts." },
  { id: "meeting-minutes", label: "Meeting Minutes", hint: "What was discussed, decided and who might follow up." },
  { id: "technical-docs", label: "Technical Documentation", hint: "Structured notes on requirements, constraints and open questions." },
  { id: "flowchart", label: "Brainstorming Flowchart", hint: "How ideas branch and connect, as a diagram." },
];
export const outputLabel = (f?: string) => OUTPUT_FORMATS.find((x) => x.id === f)?.label ?? "Summary";
export const isOutputFormat = (f: string | null | undefined): f is OutputFormat => !!f && OUTPUT_FORMATS.some((x) => x.id === f);

export function downloadText(filename: string, text: string, type = "text/markdown") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const evMd = (w: Workshop, refs?: EvidenceRef[]) => refs?.length ? "\n" + refs.map((r) => `  - ${roomName(w, r.roomId)}: "${r.quote}" (${absUrl(subPath(w.code, r.roomId, r.submissionId))})`).join("\n") : "";

export function documentMarkdown(w: Workshop, o: SavedOutput, d: OutputDocument) {
  const out = [`# ${w.title} — ${d.title}`, `Format: ${outputLabel(o.format)} · Source: ${isAI(o.source) ? "AI" : "Rule-based"} (${o.source}) · ${o.submissionCount} notes · Generated ${new Date(o.generatedAt).toLocaleString()}`, `## Summary\n\n${d.executiveSummary}`];
  d.sections.forEach((s) => out.push(`## ${s.heading}\n\n${s.body}${s.evidence.length ? `\n\nEvidence:${evMd(w, s.evidence)}` : ""}`));
  out.push(`## Next steps\n\n_Owners are proposed, not agreed._\n\n` + (d.nextSteps.length ? d.nextSteps.map((n, i) => `${i + 1}. ${n.action}\n   - Proposed owner: ${n.owner}\n   - Timeframe: ${n.timeframe}${n.evidence.length ? `\n   - Evidence:${evMd(w, n.evidence)}` : ""}`).join("\n") : "_None proposed._"));
  if (d.limitations.length) out.push(`## Limitations\n\n` + d.limitations.map((l) => `- ${l}`).join("\n"));
  return out.join("\n\n");
}

export function flowchartMarkdown(w: Workshop, o: SavedOutput) {
  const f = o.flowchart; const d = o.document;
  const label = new Map(f?.nodes.map((n) => [n.id, n.label]) ?? []);
  const out = [`# ${w.title} — ${d?.title ?? "Brainstorming flowchart"}`, `Source: ${isAI(o.source) ? "AI" : "Rule-based"} (${o.source}) · ${o.submissionCount} notes · Generated ${new Date(o.generatedAt).toLocaleString()}`];
  if (d?.executiveSummary) out.push(d.executiveSummary);
  if (f) {
    out.push(`## Ideas\n\n` + f.nodes.map((n) => `### ${n.label}\n${n.detail}${n.evidence.length ? `\n\nEvidence:${evMd(w, n.evidence)}` : ""}`).join("\n\n"));
    out.push(`## Connections\n\n` + (f.edges.length ? f.edges.map((e) => `- ${label.get(e.from) ?? e.from} -> ${label.get(e.to) ?? e.to}${e.label ? ` (${e.label})` : ""}`).join("\n") : "_None._"));
  }
  if (d?.sections.length) d.sections.forEach((s) => out.push(`## ${s.heading}\n\n${s.body}`));
  if (d?.limitations.length) out.push(`## Limitations\n\n` + d.limitations.map((l) => `- ${l}`).join("\n"));
  return out.join("\n\n");
}

export function outputMarkdown(w: Workshop, o: SavedOutput) {
  if (o.format === "flowchart") return flowchartMarkdown(w, o);
  if (o.document) return documentMarkdown(w, o, o.document);
  if (o.analysis) return synthesisMarkdown(w, o.analysis);
  return `# ${w.title}\n\nNo content in this output.`;
}

export type FlowLayout = { w: number; h: number; nodes: { id: string; x: number; y: number; lines: string[]; level: number }[]; edges: { from: string; to: string; label: string; d: string; lx: number; ly: number }[] };
export const FLOW_NODE_W = 200, FLOW_NODE_H = 76;
export function wrapLabel(t: string, max = 24, lines = 3) {
  const words = t.split(/\s+/).filter(Boolean); const out: string[] = []; let cur = "";
  for (const wd of words) { if ((cur + " " + wd).trim().length > max && cur) { out.push(cur); cur = wd; } else cur = (cur + " " + wd).trim(); }
  if (cur) out.push(cur);
  if (out.length > lines) { const k = out.slice(0, lines); k[lines - 1] = k[lines - 1].slice(0, max - 3) + "..."; return k; }
  return out.map((l) => (l.length > max ? l.slice(0, max - 3) + "..." : l));
}
export function layoutFlowchart(f: BrainstormFlowchart): FlowLayout {
  const nodes = f.nodes.slice(0, 14); const ids = new Set(nodes.map((n) => n.id));
  const edges = f.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  const level = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  for (let i = 0; i < nodes.length; i++) for (const e of edges) { const l = (level.get(e.from) ?? 0) + 1; if (l > (level.get(e.to) ?? 0) && l < nodes.length) level.set(e.to, l); }
  const rows: string[][] = [];
  nodes.forEach((n) => { const l = level.get(n.id) ?? 0; (rows[l] ??= []).push(n.id); });
  const compact = rows.filter(Boolean);
  const gx = 36, gy = 70, pad = 24;
  const maxRow = Math.max(1, ...compact.map((r) => r.length));
  const W = pad * 2 + maxRow * FLOW_NODE_W + (maxRow - 1) * gx;
  const pos = new Map<string, { x: number; y: number; level: number }>();
  compact.forEach((r, li) => { const rw = r.length * FLOW_NODE_W + (r.length - 1) * gx; const x0 = (W - rw) / 2; r.forEach((id, i) => pos.set(id, { x: x0 + i * (FLOW_NODE_W + gx), y: pad + li * (FLOW_NODE_H + gy), level: li })); });
  const H = pad * 2 + compact.length * FLOW_NODE_H + (compact.length - 1) * gy;
  return {
    w: W, h: H,
    nodes: nodes.map((n) => ({ id: n.id, ...pos.get(n.id)!, lines: wrapLabel(n.label) })),
    edges: edges.map((e) => {
      const a = pos.get(e.from)!, b = pos.get(e.to)!;
      const x1 = a.x + FLOW_NODE_W / 2, y1 = a.y + FLOW_NODE_H, x2 = b.x + FLOW_NODE_W / 2, y2 = b.y;
      const up = y2 <= y1; const my = up ? Math.max(y1, y2 + FLOW_NODE_H) + 30 : (y1 + y2) / 2;
      const d = up ? `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2 + FLOW_NODE_H}` : `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2 - 6}`;
      return { from: e.from, to: e.to, label: e.label, d, lx: (x1 + x2) / 2, ly: my };
    }),
  };
}
export function serializeSvg(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.removeAttribute("class");
  return `<?xml version="1.0" encoding="UTF-8"?>\n` + new XMLSerializer().serializeToString(clone);
}
export const isExternal = (s?: Pick<Submission, "source">) => !!s && s.source === "external";
export const newImportId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `imp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
export const clearLastContextFor = (code: string) => { const l = getLastContext(); if (l && l.code === code) { ls.set("bl.last", "null");window.dispatchEvent(new Event("bl-context-changed")); } };
