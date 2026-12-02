import mongoose from "mongoose";

/** @deprecated Profile data now belongs on User; retained for legacy migration only. */
const profileSchema = new mongoose.Schema({
  name: { type: String, default: "My User" },
  email: { type: String, default: "" },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
});

export default mongoose.model("Profile", profileSchema);