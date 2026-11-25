import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { HttpError } from "./http-error";

export type UserActor={kind:"user";userId:string;email:string;name:string;sessionHash:string;permission:"read"|"organize"|"room"|"unlock";roomId?:string};
export type Actor=UserActor|{kind:"worker"};
const context=new AsyncLocalStorage<Actor>();
export const runAsActor=<T>(actor:Actor,fn:()=>T)=>context.run(actor,fn);
export const runAsWorker=<T>(fn:()=>T)=>context.run({kind:"worker"},fn);
export function actor():Actor{
  const value=context.getStore();
  if(!value)throw new HttpError(401,"Sign in to access private workshop records.");
  return value;
}
export function userActor():UserActor{
  const value=actor();
  if(value.kind!=="user")throw new HttpError(403,"A verified account is required.");
  return value;
}
export const tokenHash=(token:string)=>createHash("sha256").update(token).digest("hex");
