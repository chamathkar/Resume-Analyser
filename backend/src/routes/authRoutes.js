import { Router } from "express";

export function createAuthRoutes({ authController, requireAuth, authLimiter }) {
  const router = Router();
  router.post("/register", authLimiter, authController.register);
  router.post("/login", authLimiter, authController.login);
  router.get("/me", requireAuth, authController.me);
  router.post("/logout", requireAuth, authController.logout);
  return router;
}
