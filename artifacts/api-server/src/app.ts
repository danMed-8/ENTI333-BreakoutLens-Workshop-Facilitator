import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { HttpError } from "./lib/workshop-store";
import type { ErrorRequestHandler } from "express";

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
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {res.status(err.status).json({error:err.message});return;}
  if(err?.name==="ZodError" || err?.type==="entity.parse.failed") {
    res.status(400).json({error:"Invalid request. Check required fields and allowed values."});return;
  }
  req.log.error({err}, "Request failed");
  res.status(500).json({error:"Something went wrong while saving your workshop. Please try again."});
};
app.use(errorHandler);

export default app;
