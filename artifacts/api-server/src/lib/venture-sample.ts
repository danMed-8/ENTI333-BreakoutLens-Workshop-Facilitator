import { randomUUID } from "node:crypto";
import { saveNewWorkshop, now, type Workshop } from "./workshop-store";

export const ventureInput={
  title:"Launch Lab — validate before you build",
  topic:"Which campus venture should we pilot first, and what is the smallest experiment that could disprove its riskiest assumption?",
  persona:"Startup Assumption Challenger: act as an expert-informed venture mentor. Separate claims from evidence, ask who pays, challenge distribution and unit economics, and design small falsifiable tests. Never invent market research.",
  roomCount:3,stages:["Frame the opportunity","Challenge the assumptions","Design the validation"],
  playbook:"venture-validation" as const,
  context:"Launch Lab is a fictional university accelerator. Three teams have one week and a proposed $500 pilot budget each. No team has conducted customer research yet. Keep experiments feasible without building a complete product. These are organizer-provided scenario constraints, not market evidence.",
  successCriteria:"Each team leaves with one explicit risky assumption, a falsifiable experiment, a proposed owner and deadline, and a numeric pass/fail threshold. Record disagreements rather than forcing consensus.",
};
export function configureVentureRooms(w:Workshop){
  w.rooms.forEach((r,i)=>{r.name=["Team 1 · RePlate","Team 2 · SkillSwap","Team 3 · StudySpace"][i]||r.name;});
}
export async function createVentureSample(){
  return saveNewWorkshop(ventureInput,w=>{
    configureVentureRooms(w);
    const initial=[
      ["Students will definitely buy leftover campus meals for $5. We should launch RePlate as an app and partner with the dining hall. Cheap food and less waste make it an easy sell.",
       "I like the idea, but we have not asked students or dining staff. Could we start with a simple pickup list instead of an app? We are assuming supply will be available at a convenient time."],
      ["SkillSwap could match student tutors with students needing help. We can take 15% of each session; students already spend money on tutoring, so the marketplace should work.",
       "I would rather charge departments a subscription than take a student commission. We have no evidence either buyer would pay, and we have not checked whether tutors will join before there are customers."],
      ["StudySpace could sell a $4 monthly subscription for real-time quiet-seat availability. A full mobile app with library sensors would make it much better than campus maps.",
       "With $500 we cannot install sensors across campus. Let us test a manually updated availability page in one building first. I am not convinced students will pay when library seats themselves are free."],
    ];
    w.rooms.forEach((room,i)=>initial[i]!.forEach((content,j)=>{
      room.submissions.push({id:randomUUID(),content,contributor:["Alex (sample)","Taylor (sample)"][j]!,participantId:`sample-${i}-${j}`,
        stage:0,createdAt:now(),source:"sample-simulated"});
    }));
  });
}
