import { useState, useEffect } from "react";
import "./App.css";

const PROFILE_API = "http://localhost:5000/api/profile";
const FIELDS = [
  { key: "name", label: "Full Name", type: "text", placeholder: "Enter your name" },
  { key: "email", label: "Email Address", type: "email", placeholder: "Enter your email" },
];

export default function Profile({ onBack, token }) {
  const [form, setForm] = useState({ name: "", email: "" });
  const [saved, setSaved] = useState({ name: "", email: "" });
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);

  const authHeaders = {
    "Content-Type": "application/json",
    ...(token || localStorage.getItem("habitflow_token")
      ? { Authorization: `Bearer ${token || localStorage.getItem("habitflow_token")}` }
      : {}),
  };

  useEffect(() => {
    fetch(PROFILE_API, { headers: authHeaders })
      .then((res) => res.json())
      .then((data) => {
        const next = { name: data.name || "", email: data.email || "" };
        setForm(next);
        setSaved(next);
      })
      .catch((error) => console.log("Profile Error:", error))
      .finally(() => setLoading(false));
  }, []);

  const saveProfile = async () => {
    try {
      const response = await fetch(PROFILE_API, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Profile save failed");

      const next = { name: data.name ?? form.name, email: data.email ?? form.email };
      setForm(next);
      setSaved(next);
      setIsEditing(false);
      alert("Profile Updated Successfully! 💚");
    } catch (error) {
      console.log("Save Error:", error);
      alert("Profile update nahi hua. Please try again.");
    }
  };

  const cancelEdit = () => {
    setForm(saved);
    setIsEditing(false);
  };

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <h2>🌱 HabitFlow</h2>
        <nav>
          <a href="#dashboard" onClick={(e) => { e.preventDefault(); onBack(); }}>🏠 Dashboard</a>
          <a className="active" href="#profile">👤 My Profile</a>
        </nav>
        <p className="sidebar-bottom">Build Better Every Day ✨</p>
      </aside>

      <main className="main-content profile-page">
        <header>
          <div>
            <h1>My Profile 👤</h1>
            <p>Manage your personal information.</p>
          </div>
        </header>

        <section className="profile-banner">
          <h2>Welcome to Your Profile! 💜</h2>
          <p>Keep your personal details updated.</p>
        </section>

        <section className="profile-card">
          <div className="profile-top">
            <div className="profile-avatar">👩🏻</div>
            <div className="profile-heading">
              <h2>{loading ? "Loading..." : form.name || "Your Name"}</h2>
              <p>{form.email || "Add your email address"}</p>
              <span className="member-badge">🌱 HabitFlow Member</span>
            </div>
          </div>

          <div className="profile-info">
            <h3>Personal Information</h3>
            <div className="profile-fields">
              {FIELDS.map(({ key, label, type, placeholder }) => (
                <div className="profile-field" key={key}>
                  <label>{label}</label>
                  <input
                    type={type}
                    value={form[key]}
                    disabled={!isEditing}
                    placeholder={placeholder}
                    onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                  />
                </div>
              ))}
            </div>

            <div className="profile-actions">
              {isEditing ? (
                <>
                  <button type="button" onClick={saveProfile}>💾 Save Changes</button>
                  <button type="button" className="cancel-btn" onClick={cancelEdit}>Cancel</button>
                </>
              ) : (
                <button type="button" onClick={() => setIsEditing(true)}>✏️ Edit Profile</button>
              )}
            </div>
          </div>

          <button type="button" className="profile-back" onClick={onBack}>← Back to Dashboard</button>
        </section>
      </main>
    </div>
  );
}