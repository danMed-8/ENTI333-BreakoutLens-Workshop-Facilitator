import type { Workshop, Room, Note, Synthesis } from "./workshop-store";
import { now } from "./workshop-store";

const topics = [
  {title:"Affordability & funding", re:/cost|budget|fund|price|afford|fee|subsid|free|dollar/i, why:"Without a funding owner and affordability check, a promising proposal may exclude the people it should help."},
  {title:"Accessibility & inclusion", re:/accessib|disabil|wheelchair|inclusive|equity|equitable/i, why:"A solution that works for the average student can still exclude disabled students or people with different needs."},
  {title:"Privacy & consent", re:/privacy|consent|personal data|surveillance|data protection/i, why:"Collecting or sharing personal information without clear consent can undermine trust and create policy risks."},
  {title:"Measuring success", re:/metric|measure|baseline|evaluation|success criteria|kpi/i, why:"Without a baseline and measurable outcome, the university cannot tell whether the intervention helped."},
  {title:"Ownership & maintenance", re:/maintain|maintenance|owner|accountab|operat|responsib/i, why:"Pilots often fail after launch when nobody owns delivery, repairs, or ongoing decisions."},
  {title:"Evidence & validation", re:/survey|interview|evidence|research|validat|experiment|test|pilot/i, why:"Testing with affected people reduces the risk of investing in an attractive but unproven assumption."},
  {title:"Environmental impact", re:/carbon|emission|sustainab|climate|environment|green/i, why:"Compare full lifecycle effects so a visible improvement does not simply move the harm elsewhere."},
  {title:"Safety & safeguarding", re:/safety|safe |safeguard|harass|security|emergency/i, why:"Unexamined safety risks can disproportionately affect vulnerable users and block adoption."},
];
const excerpt = (s:string, n=170) => s.length > n ? `${s.slice(0,n)}…` : s;
export function fallbackNote(w:Workshop, room:Room):Note {
  const ideas = room.submissions.filter(s => s.stage === w.currentStage);
  const text = ideas.map(s=>s.content).join(" ");
  const uncovered = topics.filter(t=>!t.re.test(text));
  const focus = uncovered[0]!;
  const first = ideas[0]!;
  const persona = /startup/i.test(w.persona) ? "Treat demand as an assumption, not a fact."
    : /case/i.test(w.persona) ? "Narrow the decision, define the affected group, and separate evidence from assumptions."
    : /ethic|policy/i.test(w.persona) ? "Challenge who benefits, who bears the burden, and whose consent is missing."
    : `Use the lens “${excerpt(w.persona,120)}” to challenge the proposal rather than endorsing it.`;
  return {
    summary: `${room.name} has ${room.submissions.length} total responses, including ${ideas.length} in “${w.stages[w.currentStage]}”. This stage starts with “${excerpt(first.content)}”${ideas.length>1?` and also considers “${excerpt(ideas[ideas.length-1]!.content,120)}”`:""}.${room.submissions.some(s=>s.stage!==w.currentStage)?` Earlier stages raised “${excerpt(room.submissions.find(s=>s.stage!==w.currentStage)!.content,120)}”.`:""}`,
    coaching: `${persona} ${focus.title} is not explicit in these stage responses. ${focus.why}${w.curveballs.length?` Revisit the live constraint: “${excerpt(w.curveballs[w.curveballs.length-1]!.content,140)}”.`:""}`,
    questions: [
      `For “${excerpt(first.content,90)}”, what evidence would change your mind, and whose perspective could provide it?`,
      `How will your next step address ${focus.title.toLowerCase()}${w.currentStage===w.stages.length-1?"—with a named owner and a measurable outcome":", before choosing a preferred solution"}?`,
    ],
    keyPoints: [...new Set(room.submissions.map(s=>excerpt(s.content)))].slice(-6), stage:w.currentStage,
    source:"deterministic",createdAt:now(),
  };
}
export function fallbackSynthesis(w:Workshop):Synthesis {
  const active=w.rooms.filter(r=>r.submissions.length>0);
  const texts=w.rooms.map(r=>({room:r.name,text:r.submissions.map(s=>s.content).join(" ")}));
  const all=texts.map(t=>t.text).join(" ");
  const themes=topics.flatMap(t=>{
    const rooms=texts.filter(r=>t.re.test(r.text)).map(r=>r.room);
    return rooms.length>=2?[{title:t.title,description:`${rooms.join(" and ")} independently raised ${t.title.toLowerCase()}. This is shared attention, not proof of agreement on a solution.`,rooms,whyItMatters:t.why}]:[];
  });
  const tensions:Synthesis["tensions"]=[];
  const pairs=[
    {a:/\bfree\b|subsid|no fee/i,b:/\bcharge\b|user fee|paid |subscription|parking fee/i,title:"Universal access vs. user-funded delivery"},
    {a:/shuttle|bus|transit/i,b:/bike|cycling|walk|scooter/i,title:"Shared transit vs. active transport"},
    {a:/mandatory|require|ban |restrict/i,b:/voluntary|incentiv|choice|opt.in/i,title:"Requirements vs. voluntary adoption"},
    {a:/build|infrastructure|capital/i,b:/pilot|small.scale|experiment/i,title:"Upfront investment vs. reversible pilots"},
  ];
  for(const p of pairs) {
    const a=texts.filter(t=>p.a.test(t.text)),b=texts.filter(t=>p.b.test(t.text));
    if(a.some(x=>b.some(y=>x.room!==y.room))) tensions.push({
      title:p.title, description:`${a.map(x=>x.room).join(", ")} raised one approach while ${b.map(x=>x.room).join(", ")} raised an alternative. These are potential trade-offs to validate in debrief, not confirmed disagreement.`,
      rooms:[...new Set([...a,...b].map(x=>x.room))],whyItMatters:"Make the decision criteria explicit before treating different proposals as compatible.",
    });
  }
  if(!tensions.length) tensions.push({title:"No explicit cross-room disagreement established",description:"The available responses do not establish opposing positions. Ask rooms to compare priorities instead of inventing a conflict.",rooms:active.map(r=>r.name),whyItMatters:"Different ideas are not necessarily disagreements; participants should confirm the trade-off."});
  const gaps=topics.filter(t=>!t.re.test(all)).slice(0,5).map(t=>({
    title:t.title,description:`No explicit discussion of ${t.title.toLowerCase()} was detected in any room's submitted responses. This is a candidate gap based on keyword checks; verify it with participants.`,rooms:[] as string[],whyItMatters:t.why,
  }));
  const empty=w.rooms.filter(r=>!r.submissions.length);
  if(empty.length) gaps.unshift({title:"Missing room perspectives",description:`${empty.map(r=>r.name).join(", ")} have not submitted responses; their views are absent from this report.`,rooms:empty.map(r=>r.name),whyItMatters:"Silence cannot be interpreted as agreement or lack of relevant insight."});
  return {themes,tensions,gaps,debriefPrompts:[
    `Which shared priority${themes[0]?`, such as ${themes[0].title.toLowerCase()},`:""} should guide the whole workshop, and what evidence supports it?`,
    `Which competing proposals could we test together rather than choosing between them today?`,
    `Who should speak to the missing perspective on ${gaps[0]?.title.toLowerCase()??"implementation"}, and what would change if we heard them?`,
    "What is the smallest next experiment, who owns it, and what measurable result would make us stop or continue?",
  ],source:"deterministic",generatedAt:now(),submissionCount:w.rooms.reduce((n,r)=>n+r.submissions.length,0)};
}
