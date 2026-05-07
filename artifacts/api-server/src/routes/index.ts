import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import profileRouter from "./profile";
import contactsRouter from "./contacts";
import alertsRouter from "./alerts";
import classifyRouter from "./classify";
import transcriptRouter from "./transcript";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use(profileRouter);
router.use(contactsRouter);
router.use(alertsRouter);
router.use("/classify", classifyRouter);
router.use("/transcript", transcriptRouter);

export default router;
