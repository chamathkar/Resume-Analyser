import { Router } from "express";

export function createJobRoutes({ jobController, requireAuth }) {
  const router = Router();
  router.use(requireAuth);
  router.post("/", jobController.create);
  router.get("/", jobController.list);
  router.get("/:id", jobController.getById);
  router.delete("/:id", jobController.remove);
  return router;
}
