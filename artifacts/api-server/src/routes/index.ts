import { Router, type IRouter } from "express";
import healthRouter from "./health";
import workshopsRouter from "./workshops";
import audioRouter from "./audio";
import roomKnowledgeRouter from "./room-knowledge";
import organizationsRouter from "./organizations";
import outputsRouter from "./outputs";
import accessRouter from "./access";

const router: IRouter = Router();

router.use(healthRouter);
router.use(accessRouter);
router.use(workshopsRouter);
router.use(audioRouter);
router.use(roomKnowledgeRouter);
router.use(organizationsRouter);
router.use(outputsRouter);

export default router;
