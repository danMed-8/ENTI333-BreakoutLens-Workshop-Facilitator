import { Router,type IRouter } from "express";
import { ListOrganizationsResponse,CreateOrganizationBody,CreateOrganizationResponse,GetOrganizationParams,GetOrganizationResponse,
  GenerateOrganizationSummaryParams,GenerateOrganizationSummaryResponse,BrowseLibraryQueryParams,BrowseLibraryResponse } from "@workspace/api-zod";
import { listOrganizations,createOrganization,getOrganization,organizationWorkshops,saveOrganizationSummary } from "../lib/organization-store";
import { summarizeOrganization } from "../lib/organization-summary";
import { browseLibrary,HttpError } from "../lib/workshop-store";
import { withBusy } from "../lib/analysis-lock";
import { membership } from "../lib/access-policy";

const router:IRouter=Router();
router.get("/organizations",async(_req,res):Promise<void>=>{
  res.json(ListOrganizationsResponse.parse(await listOrganizations()));
});
router.post("/organizations",async(req,res):Promise<void>=>{
  res.status(201).json(CreateOrganizationResponse.parse(await createOrganization(CreateOrganizationBody.parse(req.body))));
});
router.get("/organizations/:organizationId",async(req,res):Promise<void>=>{
  const {organizationId}=GetOrganizationParams.parse(req.params);
  res.json(GetOrganizationResponse.parse(await getOrganization(organizationId)));
});
router.post("/organizations/:organizationId/summary",async(req,res):Promise<void>=>{
  const {organizationId}=GenerateOrganizationSummaryParams.parse(req.params);
  await membership(organizationId,true);
  const result=await withBusy(`org:${organizationId}`,async()=>{
    const org=await getOrganization(organizationId);
    if(org.summary&&!org.summary.stale)return org;
    const workshops=await organizationWorkshops(organizationId);
    if(!workshops.some(w=>w.rooms.some(r=>r.submissions.length)))throw new HttpError(400,"No readable contributions yet. Unlock a source room with its password, or add notes to a room you can access.");
    const summary=await summarizeOrganization(org,workshops);
    return saveOrganizationSummary(organizationId,summary);
  });
  res.json(GenerateOrganizationSummaryResponse.parse(result));
});
router.get("/library",async(req,res):Promise<void>=>{
  res.json(BrowseLibraryResponse.parse(await browseLibrary(BrowseLibraryQueryParams.parse(req.query))));
});
export default router;
