import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { ask } from "./ai";
import { HttpError, now, saveNewWorkshop, markReportStale, type Workshop } from "./workshop-store";
import { logger } from "./logger";
import { demoRoundSchema } from "./demo-response";
import { configureVentureRooms, ventureInput } from "./venture-sample";

export function createDemoWorkshop() {
  return saveNewWorkshop({...ventureInput,title:"Live AI Demo — Launch Lab"},w=>{
    configureVentureRooms(w);
    w.demo={rounds:[],participants:[
      {id:"demo-maya",name:"Maya",roomId:"1",perspective:"RePlate founder: sell surplus campus meals at a discount; initially assume lower prices guarantee demand and prioritize building the app."},
      {id:"demo-jordan",name:"Jordan",roomId:"1",perspective:"RePlate operations lead: question pickup reliability, food safety, dining hall incentives and unsupported willingness-to-pay assumptions; favor a manual test."},
      {id:"demo-sam",name:"Sam",roomId:"2",perspective:"SkillSwap founder: student tutoring marketplace with a 15% commission; initially assume tutors and students will both join if the app is polished."},
      {id:"demo-priya",name:"Priya",roomId:"2",perspective:"SkillSwap discovery lead: challenge two-sided acquisition and who pays; consider a department-funded alternative and small concierge pilot."},
      {id:"demo-riley",name:"Riley",roomId:"3",perspective:"StudySpace founder: real-time quiet-seat availability with a $4 monthly student subscription; initially prioritize sensors and a mobile app."},
      {id:"demo-morgan",name:"Morgan",roomId:"3",perspective:"StudySpace feasibility lead: question whether students pay for free library seats; favor manually updated availability and evidence before infrastructure."},
    ]};
  });
}

export function demoContext(w:Workshop) {
  return JSON.stringify({stage:w.currentStage,curveballs:w.curveballs,rooms:w.rooms,demo:w.demo,interventions:w.interventions});
}
export async function generateDemoRound(w:Workshop) {
  if(!w.demo) throw new HttpError(400,"This is not a live AI demo. Start a live AI demo from the dashboard.");
  const roundSchema=demoRoundSchema(w.currentStage,w.demo.participants.map(p=>p.id));
  const {$schema:_schemaVersion,...responseSchema}=z.toJSONSchema(roundSchema);
  let raw:unknown;
  try {
    raw=await ask(`Simulate the SIX fictional university workshop participants supplied in the roster. This is a disclosed simulation, not real student testimony. Generate one new response per participant, using their exact participantId. Return JSON {responses:[{participantId:string,content:string}]} with exactly six unique responses. Each 2-4 sentences, conversational, specific, and distinct. Each participant only knows their own room's prior submissions and facilitation notes plus the public workshop topic, stage, and curveballs; do not give them knowledge of other rooms. In each room the second response should constructively question or build on the first. Preserve different priorities and avoid automatic consensus. Do not claim to have conducted real surveys or experiments; label proposed evidence as future work.
STAGE 1 (index 0): propose initial ideas; do not preemptively cover every ethical blind spot, leave realistic assumptions to challenge.
STAGE 2 (index 1): explicitly critique an assumption from your own earlier proposal or a room colleague; revise the proposal, identify what you changed, and propose a validation test. Do not simply repeat stage 1.
STAGE 3 (index 2 or final): build on earlier stages with a concrete risk/mitigation, a proposed named role to own the next action, a timeframe, and measurable success criteria; make differences between roles visible.
REQUIRED STRUCTURED FIELDS: at stage index 1 every response MUST also include nonempty string fields challengedAssumption, revision, validationTest. At stage index 2 or greater every response MUST also include nonempty string fields nextAction, owner (a proposed role, not a real assignment), timeframe, successMeasure (include a numeric target), risk, mitigation. Include these alongside participantId and content in each response object. Keep content to a short summary; the structured fields will be displayed with it.
On repeat rounds within a stage add something new, answer room facilitation questions, and acknowledge a prior room contribution instead of repeating.
Each room may have targetedQuestions. Every participant in that room MUST answer its latest open targeted question with a concrete change or a reasoned disagreement; do not answer questions targeted at other rooms. The server links your reply to that question. Questions are not evidence that research has been done.
If ANY curveballs have been pushed, every response must explicitly address the latest curveball with a concrete change to its proposal; treat all previous curveballs as continuing constraints. Never invent a new curveball or advance the stage. Only the facilitator controls these. Use the custom stage title if provided.`,
      {topic:w.topic,stageIndex:w.currentStage,stageTitle:w.stages[w.currentStage],round:w.demo.rounds.length+1,
        playbook:w.playbook,organizerMaterial:w.context,successCriteria:w.successCriteria,
        participants:w.demo.participants,curveballs:w.curveballs,
        rooms:w.rooms.map(r=>({id:r.id,name:r.name,submissions:r.submissions,notes:r.notes,
          targetedQuestions:(w.interventions||[]).filter(i=>i.roomIds.includes(r.id)&&i.status!=="addressed")})),
      },responseSchema);
  }catch{
    logger.warn("Live demo participant generation failed; no simulated responses saved");
    throw new HttpError(503,"The live AI participants could not respond. Nothing was added. Please try again.");
  }
  if(!raw) throw new HttpError(503,"Live AI access is unavailable. No canned responses were added; try again when AI access is available.");
  const parsed=roundSchema.safeParse(raw);
  if(!parsed.success) {
    logger.warn({issues:parsed.error.issues.map(issue=>({path:issue.path,code:issue.code}))},"Invalid live demo response structure");
    throw new HttpError(502,"AI returned an incomplete participant round. Nothing was added; please try again.");
  }
  const expected=new Set(w.demo.participants.map(p=>p.id));
  const ids=new Set(parsed.data.responses.map(r=>r.participantId));
  if(ids.size!==expected.size || [...ids].some(id=>!expected.has(id))) {
    logger.warn({expectedCount:expected.size,receivedCount:ids.size,unknownCount:[...ids].filter(id=>!expected.has(id)).length},"Invalid live demo participant roster");
    throw new HttpError(502,"AI returned an unexpected participant roster. Nothing was added; please try again.");
  }
  return parsed.data.responses.map(response=>{
    // The stage-specific parser guarantees these fields before anything is saved.
    const fields=response as typeof response & {
      challengedAssumption?:string;revision?:string;validationTest?:string;
      nextAction?:string;owner?:string;timeframe?:string;successMeasure?:string;risk?:string;mitigation?:string;
    };
    if(w.currentStage===1){
      if(!fields.challengedAssumption||!fields.revision||!fields.validationTest)
        throw new HttpError(502,"AI omitted a stage-2 assumption, revision, or test. Nothing was added; please try again.");
      response.content+=`\n\nAssumption challenged: ${fields.challengedAssumption}\nChanged proposal: ${fields.revision}\nValidation test: ${fields.validationTest}`;
    } else if(w.currentStage>=2){
      if(!fields.nextAction||!fields.owner||!fields.timeframe||!fields.successMeasure||!fields.risk||!fields.mitigation)
        throw new HttpError(502,"AI omitted a stage-3 next step, owner, measure, or risk. Nothing was added; please try again.");
      response.content+=`\n\nNext action: ${fields.nextAction}\nProposed owner: ${fields.owner}\nTimeframe: ${fields.timeframe}\nSuccess measure: ${fields.successMeasure}\nRisk: ${fields.risk}\nMitigation: ${fields.mitigation}`;
    }
    return response;
  });
}
export function applyDemoRound(w:Workshop,responses:Awaited<ReturnType<typeof generateDemoRound>>) {
  const demo=w.demo!;
  const number=demo.rounds.length+1,createdAt=now();
  for(const p of demo.participants) {
    const content=responses.find(r=>r.participantId===p.id)!.content.trim();
    const room=w.rooms.find(r=>r.id===p.roomId)!;
    const question=(w.interventions||[]).filter(i=>i.roomIds.includes(p.roomId)&&i.status!=="addressed").at(-1);
    room.submissions.push({id:randomUUID(),content,contributor:`${p.name} (AI)`,participantId:p.id,
      stage:w.currentStage,createdAt,source:"ai-demo",demoRound:number,...(question?{interventionId:question.id}:{})});
  }
  demo.rounds.push({number,stage:w.currentStage,curveballCount:w.curveballs.length,createdAt,responseCount:responses.length});
  markReportStale(w);
}
