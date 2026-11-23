import { randomUUID } from "node:crypto";
import { saveNewWorkshop, now, stages } from "./workshop-store";
import { fallbackNote, fallbackSynthesis } from "./fallback";

export function createSample() {
  return saveNewWorkshop({
    title:"Rethinking the campus commute",
    topic:"How might we reduce single-occupancy car trips to campus by 30% by 2030 while making commuting more affordable for students?",
    persona:"Campus Policy & Ethics Reviewer",roomCount:3,stages,
  },w=>{
    const ideas=[
      [
        ["Maya","Run a free electric shuttle from the main off-campus student housing areas every 15 minutes during peak hours."],
        ["Jordan","Partner with the city to extend the student transit pass to evening and weekend bus service."],
        ["Maya","Fund the shuttle by increasing parking fees, but survey students who commute from outside the city first."],
        ["Alex","Pilot one bus route for a semester and measure ridership and carbon emissions against a baseline."],
      ],
      [
        ["Sam","Build protected bike lanes connecting campus to nearby neighborhoods and provide secure bike storage."],
        ["Priya","Offer subsidized e-bike rentals so longer commutes do not require a car."],
        ["Sam","Charge a small user fee for bike rentals to cover maintenance rather than offering everything free."],
        ["Taylor","Winter cycling is a major assumption. Interview students about seasonal barriers before building infrastructure."],
      ],
      [
        ["Riley","Create a student carpool matching platform for commuters who live beyond bus routes."],
        ["Morgan","Use voluntary incentives like priority parking for carpools instead of a mandatory ban on cars."],
        ["Chen","A small-scale carpool pilot could be funded from the sustainability budget."],
        ["Riley","Measure weekly single-occupancy trips before and after the pilot to evaluate emissions reductions."],
      ],
    ];
    w.rooms.forEach((room,i)=>{
      room.submissions=ideas[i]!.map(([contributor,content])=>({id:randomUUID(),content:content!,contributor:contributor!,participantId:`sample-${contributor}`,stage:0,createdAt:now()}));
      room.notes.push(fallbackNote(w,room));
    });
    w.synthesis=fallbackSynthesis(w);
  });
}
