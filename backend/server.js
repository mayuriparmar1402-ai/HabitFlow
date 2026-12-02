import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";

import habitRoutes from "./routes/habitRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import authRoutes from "./routes/authRoutes.js";

dotenv.config();

const app = express();
app.use(cors(), express.json());

// API & Test Routes
app.use("/api/auth", authRoutes);
app.use("/api/habits", habitRoutes);
app.use("/api/profile", profileRoutes);
app.get("/", (req, res) => res.send("Habit Tracker Backend is Running!"));
app.get("/api/test", (req, res) => res.json({ message: "Welcome to Habit Tracker!" }));

// MongoDB Connection & Server
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected Successfully!"))
  .catch((error) => console.log("MongoDB Error:", error));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));