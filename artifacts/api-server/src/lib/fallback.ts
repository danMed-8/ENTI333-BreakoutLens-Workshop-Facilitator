import type { Workshop, Room, Note, Synthesis, CurveballSuggestion } from "./workshop-store";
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
export function fallbackCurveball(w:Workshop):CurveballSuggestion {
  if(!w.playbook||w.playbook==="open-workshop"){
    const active=w.rooms.filter(r=>r.submissions.length);
    return {
      content:`Hypothetical challenge: a key assumption behind your current idea turns out to be wrong. What would change, whose perspective could explain the mistake, and what would help you decide what to do next?`,
      rationale:"This rule-based fallback reviews the assumptions behind the supplied ideas. It has not verified a missing angle or a disagreement.",
      evidence:active.slice(0,3).map(r=>`${r.name}: “${excerpt(r.submissions.at(-1)!.content,150)}”`),
      rooms:active.map(r=>r.name),source:"deterministic",generatedAt:now(),stage:w.currentStage,
      submissionCount:w.rooms.reduce((n,r)=>n+r.submissions.length,0),curveballCount:w.curveballs.length,
    };
  }
  const analysis=fallbackSynthesis(w);
  const previous=w.curveballs.map(c=>c.content).join(" ").toLowerCase();
  const gap=analysis.gaps.find(g=>!previous.includes(g.title.toLowerCase()));
  const tension=analysis.tensions.find(t=>!t.title.startsWith("No explicit")&&!previous.includes(t.title.toLowerCase()));
  const focus=gap??tension;
  const scenarios:Record<string,string>={
    "Affordability & funding":"For this hypothetical challenge, students cannot pay any new fees and no new university funding is available. Redesign your proposal and identify what you would stop doing.",
    "Accessibility & inclusion":"For this hypothetical challenge, a student accessibility panel finds that your preferred proposal excludes people with mobility, sensory, or financial barriers. Redesign it for an affected student and explain how you will validate access.",
    "Privacy & consent":"For this hypothetical challenge, participants decline to share any identifying information. How would your proposal still work, and what information can you avoid collecting?",
    "Measuring success":"For this hypothetical challenge, the university will continue your proposal only if a six-week pilot shows measurable benefit. Define a baseline, one success measure, and a stopping rule.",
    "Ownership & maintenance":"For this hypothetical challenge, the student team hands over the project at semester's end. Name a long-term owner and redesign delivery so it does not depend on the original team.",
    "Evidence & validation":"For this hypothetical challenge, interviews contradict your strongest assumption. Identify what evidence would invalidate your proposal and design the smallest test before committing resources.",
    "Environmental impact":"For this hypothetical challenge, a lifecycle review suggests your proposal shifts environmental costs elsewhere. Identify those costs and revise the proposal to avoid that trade-off.",
    "Safety & safeguarding":"For this hypothetical challenge, an affected student raises a credible safety concern. Identify a plausible harm and change the proposal to prevent it before launch.",
    "Missing room perspectives":"Pause before deciding: a room has not submitted any ideas. Ask it for a counterproposal, then show what would change in your own recommendation.",
  };
  const active=w.rooms.filter(r=>r.submissions.length);
  const evidence=active.slice(0,3).map(r=>`${r.name}: “${excerpt(r.submissions.at(-1)!.content,150)}”`);
  const challenge=focus
    ? scenarios[focus.title]??`For this hypothetical challenge, the university can support only one approach to “${focus.title}”. Compare the alternatives using a shared criterion, identify who loses out, and propose a test that could change your recommendation.`
    : `For this hypothetical challenge, the strongest assumption behind “${excerpt(active[0]!.submissions[0]!.content,140)}” turns out to be false. Each room must name that assumption, offer a different approach, and specify evidence that would justify keeping it.`;
  return {
    content:focus?`${focus.title}: ${challenge}`:challenge,
    rationale:focus?`${focus.description} ${focus.whyItMatters}`:"The keyword-based review found no new uncovered angle. This challenge tests the evidence behind the submitted proposals rather than asserting an additional gap.",
    evidence,rooms:active.map(r=>r.name),source:"deterministic",generatedAt:now(),
    stage:w.currentStage,submissionCount:w.rooms.reduce((n,r)=>n+r.submissions.length,0),curveballCount:w.curveballs.length,
  };
}
export function fallbackNote(w:Workshop, room:Room):Note {
  const ideas = room.submissions.filter(s => s.stage === w.currentStage);
  if(!w.playbook||w.playbook==="open-workshop"){
    return {
      summary:`${room.name}: ${ideas.length} contributions in “${w.stages[w.currentStage]}”. `+
        ideas.slice(-3).map(s=>`“${excerpt(s.content,220)}”`).join(" "),
      coaching:`Rule-based coaching, not expert analysis: revisit the session's goal and distinguish what was suggested from what was supported. Use your coach lens as a prompt for discussion, not verification of the claims.`,
      questions:["Which assumption or interpretation most affects your current idea, and what supports it?",
        w.successCriteria?`How does the idea advance this goal: “${excerpt(w.successCriteria,180)}”? What is still unresolved?`:"Whose perspective is missing, and what would change your mind about the preferred approach?"],
      keyPoints:ideas.slice(-3).map(s=>excerpt(s.content,130)),
      stage:w.currentStage,source:"deterministic",createdAt:now(),
    };
  }
  const text = ideas.map(s=>s.content).join(" ");
  const uncovered = topics.filter(t=>!t.re.test(text));
  const focus = uncovered[0] || topics[5]!;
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
