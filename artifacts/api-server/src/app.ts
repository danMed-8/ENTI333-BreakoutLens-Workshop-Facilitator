import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { HttpError } from "./lib/workshop-store";
import type { ErrorRequestHandler } from "express";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { CLERK_PROXY_PATH,clerkProxyMiddleware,getClerkProxyHost } from "./middlewares/clerkProxyMiddleware";
import { privateAccess } from "./middlewares/private-access";
import { userActor } from "./lib/access-context";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.set("trust proxy",1);
app.disable("x-powered-by");
app.use(helmet({contentSecurityPolicy:false,crossOriginEmbedderPolicy:false}));
app.use(CLERK_PROXY_PATH,clerkProxyMiddleware());
app.use(cors({origin:false}));
// Audio batches are short mono WAV clips transported transiently, never stored.
app.use(express.json({limit:"2mb"}));
app.use(express.urlencoded({ extended: true }));

app.use(clerkMiddleware((req)=>({
  publishableKey:publishableKeyFromHost(getClerkProxyHost(req)??"",process.env.CLERK_PUBLISHABLE_KEY),
})));
const accountLimit=rateLimit({windowMs:60000,limit:400,keyGenerator:()=>userActor().userId,skip:req=>req.path==="/healthz",
  standardHeaders:"draft-7",legacyHeaders:false,message:{error:"Too many account requests. Please wait a minute."}});
const aiLimit=rateLimit({windowMs:60000,limit:15,keyGenerator:()=>userActor().userId,
  skip:req=>req.method!=="POST"||!/(?:facilitate|synthesis|outputs|lens-scan|curveball-suggestion|demo-round|summary)$/.test(req.path),
  standardHeaders:"draft-7",legacyHeaders:false,message:{error:"Too many AI actions. Please wait a minute before requesting another analysis."}});
app.use("/api",rateLimit({windowMs:60000,limit:3000,standardHeaders:"draft-7",legacyHeaders:false,message:{error:"Too many requests. Please wait a minute."}}),
  privateAccess,accountLimit,aiLimit,router);
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {res.status(err.status).json({error:err.message});return;}
  if(err?.type==="entity.too.large") {res.status(413).json({error:"This audio batch is too large. Pause listening and retry a shorter batch."});return;}
  if(err?.name==="ZodError" || err?.type==="entity.parse.failed") {
    res.status(400).json({error:"Invalid request. Check required fields and allowed values."});return;
  }
  req.log.error({errorType:err?.name||"Error"}, "Request failed");
  res.status(500).json({error:"Something went wrong while saving your workshop. Please try again."});
};
app.use(errorHandler);

export default app;
