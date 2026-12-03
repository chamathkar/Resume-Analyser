import jwt from "jsonwebtoken";
import { AppError } from "../utils/errors.js";

export function createAuthMiddleware(config) {
  return function requireAuth(req, _res, next) {
    const authHeader = req.headers.authorization || "";
    const [scheme, token] = authHeader.split(" ");

    if (scheme !== "Bearer" || !token) {
      return next(new AppError("Authentication token is required.", 401, "UNAUTHORIZED"));
    }

    try {
      const payload = jwt.verify(token, config.jwtSecret);
      if (!payload?.sub) {
        return next(new AppError("Invalid authentication token.", 401, "UNAUTHORIZED"));
      }
      req.user = {
        id: String(payload.sub),
        email: payload.email || "",
        name: payload.name || "",
      };
      return next();
    } catch {
      return next(new AppError("Invalid or expired authentication token.", 401, "UNAUTHORIZED"));
    }
  };
}
