import { Router } from "express";

export function createResumeRoutes({ resumeController, requireAuth, handleResumeUpload }) {
  const router = Router();
  router.use(requireAuth);
  router.post("/", handleResumeUpload, resumeController.upload);
  router.get("/", resumeController.list);
  router.get("/:id", resumeController.getById);
  router.put("/:id", handleResumeUpload, resumeController.replace);
  router.delete("/:id", resumeController.remove);
  return router;
}
