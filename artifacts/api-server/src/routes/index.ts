import { Router, type IRouter } from "express";
import healthRouter from "./health";
import workshopsRouter from "./workshops";
import audioRouter from "./audio";

const router: IRouter = Router();

router.use(healthRouter);
router.use(workshopsRouter);
router.use(audioRouter);

export default router;
