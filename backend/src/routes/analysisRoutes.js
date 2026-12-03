import { Router } from "express";

export function createAnalysisRoutes({ analysisController, requireAuth }) {
  const router = Router();
  router.use(requireAuth);
  router.post("/", analysisController.create);
  router.get("/", analysisController.list);
  router.get("/:id", analysisController.getById);
  router.delete("/:id", analysisController.remove);
  return router;
}
