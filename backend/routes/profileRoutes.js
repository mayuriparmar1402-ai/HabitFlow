import express from "express";
import User from "../models/User.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();
router.use(authMiddleware);

const handleError = (res, error) => res.status(500).json({ message: error.message });
const userFilter = (req) => ({ _id: req.user.userId });
const isDuplicateKeyError = (error) => error.code === 11000;
const profileResponse = (user) => {
  const data = user.toObject ? user.toObject() : user;
  return { ...data, userId: data._id };
};

// GET USER PROFILE
router.get("/", async (req, res) => {
  try {
    const user = await User.findOne(userFilter(req)).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });

    res.json(profileResponse(user));
  } catch (error) {
    handleError(res, error);
  }
});

// UPDATE USER PROFILE
router.put("/", async (req, res) => {
  try {
    const updateData = {};
    if (req.body.name !== undefined) {
      if (typeof req.body.name !== "string" || !req.body.name.trim()) {
        return res.status(400).json({ message: "Name is required" });
      }
      updateData.name = req.body.name.trim();
    }
    if (req.body.email !== undefined) {
      if (typeof req.body.email !== "string" || !req.body.email.trim()) {
        return res.status(400).json({ message: "Email is required" });
      }
      updateData.email = req.body.email.trim().toLowerCase();
    }

    const updatedUser = Object.keys(updateData).length
      ? await User.findOneAndUpdate(
        userFilter(req),
        { $set: updateData },
        { new: true, runValidators: true }
      ).select("-password")
      : await User.findOne(userFilter(req)).select("-password");

    if (!updatedUser) return res.status(404).json({ message: "User not found" });
    res.json(profileResponse(updatedUser));
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(400).json({ message: "Email already in use" });
    }
    handleError(res, error);
  }
});

export default router;