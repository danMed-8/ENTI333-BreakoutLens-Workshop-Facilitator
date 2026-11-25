import { clerkClient,getAuth } from "@clerk/express";
import type { RequestHandler } from "express";
import { db,accountsTable } from "@workspace/db";
import { runAsActor,tokenHash,type UserActor } from "../lib/access-context";
import { HttpError } from "../lib/http-error";

const identities=new Map<string,{expires:number;email:string;name:string}>();
export const privateAccess:RequestHandler=async(req,res,next)=>{
  try{
    if(req.path==="/healthz"){next();return;}
    const auth=getAuth(req);
    if(!auth.userId||!auth.sessionId)throw new HttpError(401,"Sign in to access your organization's private sessions.");
    // A verified provider identity, never an email/user ID supplied by the caller.
    let identity=identities.get(auth.userId);
    if(!identity||identity.expires<Date.now()){
      const u=await clerkClient.users.getUser(auth.userId);
      const primary=u.emailAddresses.find(e=>e.id===u.primaryEmailAddressId);
      if(!primary||primary.verification?.status!=="verified")throw new HttpError(403,"Verify your account email before joining an organization or room.");
      identity={email:primary.emailAddress.toLowerCase(),name:u.fullName||u.username||"",expires:Date.now()+30000};
      if(identities.size>1000)identities.clear();
      identities.set(auth.userId,identity);
      await db.insert(accountsTable).values({userId:auth.userId,email:identity.email,name:identity.name})
        .onConflictDoUpdate({target:accountsTable.userId,set:{email:identity.email,name:identity.name}});
    }
    if(!["GET","HEAD","OPTIONS"].includes(req.method)){
      if(req.get("x-breakoutlens-request")!=="1"||req.get("sec-fetch-site")==="cross-site")throw new HttpError(403,"This action must come from the BreakoutLens application.");
    }
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("Vary","Cookie");
    const value:UserActor={kind:"user",userId:auth.userId,email:identity.email,name:identity.name,sessionHash:tokenHash(auth.sessionId),permission:"read"};
    const room=/^\/workshops\/[^/]+\/rooms\/([^/]+)(?:\/([^/]+))?/.exec(req.path);
    const session=/^\/workshops\/[^/]+(?:\/|$)/.test(req.path)&&!/^\/workshops\/(sample|demo|venture-sample)$/.test(req.path);
    if(room){
      value.roomId=decodeURIComponent(room[1]);
      value.permission=room[2]==="password"||(room[2]==="coach"&&req.method==="PATCH")?"organize":room[2]==="unlock"?"unlock":"room";
    }else if(session&&!["GET","HEAD"].includes(req.method))value.permission="organize";
    runAsActor(value,()=>next());
  }catch(error){next(error);}
};
