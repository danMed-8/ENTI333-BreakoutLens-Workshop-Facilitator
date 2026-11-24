import type { Workshop } from "./workshop-store";
import type { OutputFormat,SavedOutput } from "./workshop-output";
import { evidenceRefs } from "./evidence";

export function contributorRecord(w:Workshop){
  return w.rooms.map(r=>{
    const labels=[...new Set(r.submissions.filter(s=>!s.source&&!s.demoRound&&s.contributor!=="Anonymous").map(s=>s.contributor))];
    return `${r.name}: ${labels.length?`recorded contributor labels: ${labels.join(", ")}`:"no individually verified attendee list"}.`;
  }).join("\n")+"\nShared microphones, imported labels and simulated contributors are not proof of individual attendance.";
}
export function fallbackOutputDocument(w:Workshop,format:OutputFormat,limitations:string[]):NonNullable<SavedOutput["document"]>{
  const active=w.rooms.filter(r=>r.submissions.length);
  const selected=active.flatMap(r=>r.submissions.slice(-3));
  const evidence=evidenceRefs(w,selected.map(s=>s.id));
  const excerpts=active.map(r=>`${r.name}\n${r.submissions.slice(-3).map(s=>`${s.contributor}: ${s.content}`).join("\n\n")}`).join("\n\n");
  const document={
    title:`${w.title} — ${format.replaceAll("-"," ")}`,
    executiveSummary:"AI generation was unavailable. This is a deterministic source-excerpt record; no decisions, owners, architecture or missing discussion have been inferred.",
    sections:active.map(r=>({heading:r.name,body:r.submissions.slice(-3).map(s=>`${s.contributor}: ${s.content}`).join("\n\n"),evidence:evidenceRefs(w,r.submissions.slice(-3).map(s=>s.id))})),
    nextSteps:[],limitations:["Rule-based source excerpts, not AI or expert synthesis.",...limitations],
  };
  if(format==="meeting-minutes")document.sections=[
    {heading:"Attendees / rooms",body:contributorRecord(w),evidence:[]},
    {heading:"Key discussion points",body:excerpts,evidence},
    {heading:"Recorded decisions",body:"This rule-based generator does not infer agreement. Review the cited discussion before recording decisions; proposals must not be treated as approvals.",evidence},
    {heading:"Action items and open follow-up",body:"No action, owner or deadline is inferred automatically. Ownership and timing remain unconfirmed unless explicitly recorded in the source notes.",evidence},
  ];
  if(format==="technical-docs")document.sections=[
    {heading:"System / problem overview",body:`${w.topic}${w.successCriteria?`\nGoal: ${w.successCriteria}`:""}`,evidence:[]},
    {heading:"Requirements and architecture notes",body:`Source statements below are not verified requirements or an implemented architecture:\n\n${excerpts}`,evidence},
    {heading:"Constraints",body:"Review the source statements for explicit constraints. This generator has not inferred technical requirements or selected technologies.",evidence},
    {heading:"Open technical questions",body:"Which requirements are agreed, which remain proposed, and what additional technical detail is needed?",evidence},
    {heading:"Edge cases",body:"Edge-case coverage has not been assessed. Identify situations the proposed approach does not yet address before treating these notes as a specification.",evidence},
  ];
  return document;
}
