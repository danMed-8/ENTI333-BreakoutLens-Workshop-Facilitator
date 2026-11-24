import { HttpError } from "./workshop-store";
const busy=new Set<string>();
export async function withBusy<T>(key:string,fn:()=>Promise<T>):Promise<T>{
  if(busy.has(key)) throw new HttpError(409,"An analysis is already running here. Please wait.");
  busy.add(key);
  try{return await fn();}finally{busy.delete(key);}
}
