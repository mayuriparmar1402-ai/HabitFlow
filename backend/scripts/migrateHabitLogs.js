import dotenv from "dotenv";
import mongoose from "mongoose";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Habit from "../models/Habit.js";
import HabitLog from "../models/HabitLog.js";
import Profile from "../models/Profile.js";
import User from "../models/User.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../.env") });

const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");
const normalizeHabitName = (name) => (typeof name === "string" ? name.trim().toLocaleLowerCase("en") : "");

const migrateProfiles = async () => {
  const [profiles, users] = await Promise.all([
    Profile.find().lean(),
    User.find().lean()
  ]);
  const usersById = new Map(users.map((user) => [user._id.toString(), user]));
  const summary = { profilesUpdated: 0, profileNamesCopied: 0, profileEmailsCopied: 0, unmatchedProfiles: 0 };

  for (const profile of profiles) {
    const user = profile.userId ? usersById.get(profile.userId.toString()) : null;
    if (!user) {
      summary.unmatchedProfiles += 1;
      continue;
    }

    const update = {};
    const profileName = typeof profile.name === "string" ? profile.name.trim() : "";
    const userName = typeof user.name === "string" ? user.name.trim() : "";
    if (profileName && (!userName || (profileName !== "My User" && profileName !== userName))) {
      update.name = profileName;
      summary.profileNamesCopied += 1;
    }

    const profileEmail = normalizeEmail(profile.email);
    const userEmail = normalizeEmail(user.email);
    if (profileEmail && (!userEmail || profileEmail !== userEmail)) {
      const emailOwner = await User.findOne({
        email: profileEmail,
        _id: { $ne: user._id }
      }).select("_id").lean();
      if (emailOwner) {
        throw new Error(`Cannot migrate Profile ${profile._id}: ${profileEmail} is already used by another User`);
      }
      update.email = profileEmail;
      summary.profileEmailsCopied += 1;
    }

    if (Object.keys(update).length) {
      await User.collection.updateOne({ _id: user._id }, { $set: update });
      Object.assign(user, update);
      summary.profilesUpdated += 1;
    }
  }

  return summary;
};

const renameDuplicateHabitNames = async (habits) => {
  const namesByUser = new Map();
  let duplicateNamesRenamed = 0;

  for (const habit of habits) {
    const owner = habit.userId ? habit.userId.toString() : "unassigned";
    if (!namesByUser.has(owner)) namesByUser.set(owner, new Set());
    const names = namesByUser.get(owner);
    const originalName = typeof habit.name === "string" ? habit.name.trim() : "";
    const normalizedName = normalizeHabitName(originalName);

    if (!names.has(normalizedName)) {
      names.add(normalizedName);
      if (originalName !== habit.name) {
        await Habit.collection.updateOne({ _id: habit._id }, { $set: { name: originalName } });
      }
      continue;
    }

    let suffix = 2;
    let renamedName = `${originalName} (${suffix})`;
    while (names.has(normalizeHabitName(renamedName))) {
      suffix += 1;
      renamedName = `${originalName} (${suffix})`;
    }
    await Habit.collection.updateOne({ _id: habit._id }, { $set: { name: renamedName } });
    names.add(normalizeHabitName(renamedName));
    duplicateNamesRenamed += 1;
  }

  return duplicateNamesRenamed;
};

const migrateHabitLogs = async (habits) => {
  let logsUpserted = 0;
  let habitsCleaned = 0;

  for (const habit of habits) {
    const dates = Array.isArray(habit.completedDates) ? [...new Set(habit.completedDates)] : [];
    if (dates.some((date) => typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
      throw new Error(`Habit ${habit._id} contains an invalid completedDates value`);
    }
    if (dates.length && !habit.userId) {
      throw new Error(`Habit ${habit._id} has completion history but no userId; assign an owner before migrating`);
    }

    if (habit.userId && dates.length) {
      const operations = dates.map((date) => ({
        updateOne: {
          filter: { habitId: habit._id, date },
          update: {
            $set: { userId: habit.userId },
            $setOnInsert: { habitId: habit._id, date, createdAt: new Date() }
          },
          upsert: true
        }
      }));
      const result = await HabitLog.bulkWrite(operations, { ordered: false });
      logsUpserted += result.upsertedCount || 0;
    }

    const update = { $unset: { completed: "", completedDates: "" } };
    const defaults = {};
    if (habit.isActive === undefined) defaults.isActive = true;
    if (habit.updatedAt === undefined) defaults.updatedAt = habit.createdAt || new Date();
    if (Object.keys(defaults).length) update.$set = defaults;

    const result = await Habit.collection.updateOne({ _id: habit._id }, update);
    habitsCleaned += result.modifiedCount || 0;
  }

  return { logsUpserted, habitsCleaned };
};

const main = async () => {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing from backend/.env");
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });

  const profileSummary = await migrateProfiles();
  const habits = await Habit.collection.find({})
    .sort({ userId: 1, createdAt: 1, _id: 1 })
    .toArray();
  const duplicateNamesRenamed = await renameDuplicateHabitNames(habits);
  const logSummary = await migrateHabitLogs(habits);

  console.log("Habit migration complete:");
  console.log(JSON.stringify({ ...profileSummary, duplicateNamesRenamed, ...logSummary }, null, 2));
};

main()
  .catch((error) => {
    console.error("Habit migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
