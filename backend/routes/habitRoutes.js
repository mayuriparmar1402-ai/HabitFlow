import express from "express";
import Habit from "../models/Habit.js";
import HabitLog from "../models/HabitLog.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();
router.use(authMiddleware);

const handleError = (res, error) => res.status(500).json({ message: error.message });
const habitFilter = (req) => ({ _id: req.params.id, userId: req.user.userId });
const notFound = (res) => res.status(404).json({ message: "Habit not found" });
const isDuplicateKeyError = (error) => error.code === 11000;
const getDateString = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const getHabitsWithLogs = async (userId) => {
  const habits = await Habit.find({ userId }).lean();
  if (!habits.length) return [];

  const habitIds = habits.map((habit) => habit._id);
  const logs = await HabitLog.find({ userId, habitId: { $in: habitIds } })
    .select("habitId date")
    .lean();
  const datesByHabit = new Map(habitIds.map((id) => [id.toString(), []]));

  for (const log of logs) {
    datesByHabit.get(log.habitId.toString())?.push(log.date);
  }

  const today = getDateString();
  return habits.map((habit) => {
    const completedDates = [...new Set(datesByHabit.get(habit._id.toString()) || [])].sort();
    return {
      ...habit,
      isActive: habit.isActive ?? true,
      completed: completedDates.includes(today),
      completedDates
    };
  });
};

const isValidDateString = (date) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date);

// GET ALL HABITS
router.get("/", async (req, res) => {
  try {
    res.json(await getHabitsWithLogs(req.user.userId));
  } catch (error) {
    handleError(res, error);
  }
});

// ADD NEW HABIT
router.post("/", async (req, res) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    if (!name) return res.status(400).json({ message: "Habit name is required" });

    const savedHabit = await Habit.create({ name, userId: req.user.userId });
    res.status(201).json({
      ...savedHabit.toObject(),
      completed: false,
      completedDates: []
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(400).json({ message: "A habit with this name already exists" });
    }
    handleError(res, error);
  }
});

// UPDATE HABIT
router.put("/:id", async (req, res) => {
  try {
    const updateData = {};
    if (req.body.name !== undefined) {
      if (typeof req.body.name !== "string" || !req.body.name.trim()) {
        return res.status(400).json({ message: "Habit name is required" });
      }
      updateData.name = req.body.name.trim();
    }

    const hasCompletedDates = req.body.completedDates !== undefined;
    if (hasCompletedDates && (
      !Array.isArray(req.body.completedDates) ||
      !req.body.completedDates.every(isValidDateString)
    )) {
      return res.status(400).json({ message: "completedDates must be an array of YYYY-MM-DD dates" });
    }
    if (!hasCompletedDates && req.body.completed !== undefined && typeof req.body.completed !== "boolean") {
      return res.status(400).json({ message: "completed must be a boolean" });
    }

    const updatedHabit = Object.keys(updateData).length
      ? await Habit.findOneAndUpdate(
        habitFilter(req),
        { $set: updateData },
        { new: true, runValidators: true }
      )
      : await Habit.findOne(habitFilter(req));

    if (!updatedHabit) return notFound(res);

    const habitId = updatedHabit._id;
    const userId = req.user.userId;
    if (hasCompletedDates) {
      const dates = [...new Set(req.body.completedDates)];
      const operations = dates.map((date) => ({
        updateOne: {
          filter: { habitId, userId, date },
          update: { $setOnInsert: { habitId, userId, date, createdAt: new Date() } },
          upsert: true
        }
      }));
      if (operations.length) await HabitLog.bulkWrite(operations, { ordered: false });
      await HabitLog.deleteMany({ habitId, userId, date: { $nin: dates } });
    } else if (req.body.completed !== undefined) {
      const today = getDateString();
      if (req.body.completed) {
        await HabitLog.updateOne(
          { habitId, userId, date: today },
          { $setOnInsert: { habitId, userId, date: today, createdAt: new Date() } },
          { upsert: true }
        );
      } else {
        await HabitLog.deleteOne({ habitId, userId, date: today });
      }
    }

    const habits = await getHabitsWithLogs(userId);
    res.json(habits.find((habit) => habit._id.toString() === habitId.toString()));
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(400).json({ message: "A habit with this name already exists" });
    }
    handleError(res, error);
  }
});

// DELETE HABIT
router.delete("/:id", async (req, res) => {
  try {
    const habit = await Habit.findOne(habitFilter(req)).select("_id");
    if (!habit) return notFound(res);

    await HabitLog.deleteMany({ habitId: habit._id, userId: req.user.userId });
    await Habit.deleteOne({ _id: habit._id, userId: req.user.userId });
    res.json({ message: "Habit deleted successfully" });
  } catch (error) {
    handleError(res, error);
  }
});

export default router;
