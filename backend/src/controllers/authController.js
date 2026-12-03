import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { AppError } from "../utils/errors.js";
import { loginSchema, parseWithSchema, registerSchema } from "../utils/validation.js";

function issueToken(user, config) {
  return jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      name: user.name,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export function createAuthController({ UserModel, config }) {
  return {
    async register(req, res, next) {
      try {
        const { name, email, password } = parseWithSchema(registerSchema, req.body);

        const existing = await UserModel.findOne({ email });
        if (existing) {
          throw new AppError("An account with this email already exists.", 409, "EMAIL_IN_USE");
        }

        const passwordHash = await bcrypt.hash(password, 12);
        const user = await UserModel.create({ name, email, passwordHash });
        const token = issueToken(user, config);

        res.status(201).json({
          token,
          user: serializeUser(user),
        });
      } catch (err) {
        next(err);
      }
    },

    async login(req, res, next) {
      try {
        const { email, password } = parseWithSchema(loginSchema, req.body);

        const user = await UserModel.findOne({ email }).select("+passwordHash");
        if (!user || !user.passwordHash) {
          throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
        }

        const matches = await bcrypt.compare(password, user.passwordHash);
        if (!matches) {
          throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
        }

        const token = issueToken(user, config);
        res.status(200).json({
          token,
          user: serializeUser(user),
        });
      } catch (err) {
        next(err);
      }
    },

    async me(req, res, next) {
      try {
        const user = await UserModel.findById(req.user.id);
        if (!user) {
          throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
        }
        res.status(200).json({ user: serializeUser(user) });
      } catch (err) {
        next(err);
      }
    },

    async logout(_req, res) {
      res.status(200).json({ message: "Logged out successfully." });
    },
  };
}
