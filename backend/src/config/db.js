import mongoose from "mongoose";

export async function connectDatabase(mongodbUri) {
  if (!mongodbUri) {
    throw new Error("MONGODB_URI is required to connect to MongoDB.");
  }
  mongoose.set("strictQuery", true);
  await mongoose.connect(mongodbUri, {
    serverSelectionTimeoutMS: 10000,
  });
  return mongoose.connection;
}
