import { useState, useEffect } from "react";
import "./App.css";

const BASE_URL = "http://localhost:5000/api";
const EMPTY_PROFILE = { name: "My User", email: "" };
const EMPTY_AUTH = { name: "", email: "", password: "", confirmPassword: "" };
const NAV_ITEMS = [
  { name: "Home", icon: "⌂" },
  { name: "My Habits", icon: "✓" },
  { name: "Progress", icon: "▥" },
  { name: "Profile", icon: "♙" },
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const getDateString = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const normalizeProfile = (data = {}) => ({
  name: data.name || "My User",
  email: data.email || "",
});

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("habitflow_token") || "");
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState(EMPTY_AUTH);
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  const [habits, setHabits] = useState([]);
  const [newHabit, setNewHabit] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("Home");
  const [error, setError] = useState("");

  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [profileForm, setProfileForm] = useState(EMPTY_PROFILE);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");

  const now = new Date();
  const today = getDateString(now);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(today);

  const syncProfile = (data) => {
    const clean = normalizeProfile(data);
    setProfile(clean);
    setProfileForm(clean);
  };

  const apiRequest = async (path, { method = "GET", body, auth = true } = {}) => {
    const headers = {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Request failed");
    return data;
  };

  const loadWorkspace = async () => {
    setLoading(true);
    setProfileLoading(true);
    setError("");
    setProfileError("");
    try {
      const [habitData, profileData] = await Promise.all([apiRequest("/habits"), apiRequest("/profile")]);
      setHabits(habitData);
      syncProfile(profileData);
    } catch {
      setError("Cannot connect to backend. Please check your server.");
      setProfileError("Profile load nahi ho payi. Backend server check karo.");
    } finally {
      setLoading(false);
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    if (!token) {
      setHabits([]);
      setLoading(false);
      return;
    }
    loadWorkspace();
  }, [token]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (authMode === "signup" && authForm.password !== authForm.confirmPassword) {
      return setAuthError("Passwords do not match.");
    }
    if (authForm.password.length < 6) {
      return setAuthError("Password must be at least 6 characters.");
    }

    try {
      setAuthLoading(true);
      const isSignup = authMode === "signup";
      const payload = {
        ...(isSignup ? { name: authForm.name.trim() } : {}),
        email: authForm.email.trim(),
        password: authForm.password,
      };
      const data = await apiRequest(`/auth/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        body: payload,
        auth: false,
      });
      localStorage.setItem("habitflow_token", data.token);
      syncProfile(data.user);
      setToken(data.token);
      setAuthForm(EMPTY_AUTH);
      setActiveTab("Home");
    } catch (err) {
      setAuthError(err.message || "Unable to connect to the server.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("habitflow_token");
    setToken("");
    setHabits([]);
    syncProfile(EMPTY_PROFILE);
    setActiveTab("Home");
    setShowAccountMenu(false);
    setLoading(false);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    const details = { name: profileForm.name.trim(), email: profileForm.email.trim() };
    if (!details.name) return setProfileError("Please enter your name.");

    try {
      setProfileSaving(true);
      setProfileError("");
      const data = await apiRequest("/profile", { method: "PUT", body: details });
      syncProfile({ ...details, ...data });
      setIsEditingProfile(false);
    } catch {
      setProfileError("Profile save nahi hui. Backend aur MongoDB connection check karo.");
    } finally {
      setProfileSaving(false);
    }
  };

  const addHabit = async (e) => {
    e.preventDefault();
    const name = newHabit.trim();
    if (!name) return;
    try {
      const data = await apiRequest("/habits", {
        method: "POST",
        body: { name, completed: false, completedDates: [] },
      });
      setHabits((prev) => [...prev, data]);
      setNewHabit("");
      setError("");
    } catch {
      alert("Habit could not be added. Please try again.");
    }
  };

  const toggleHabit = async (habit) => {
    const dates = habit.completedDates || [];
    const updatedDates = habit.completed
      ? dates.filter((d) => d !== today)
      : [...new Set([...dates, today])];
    const updatedHabit = { ...habit, completed: !habit.completed, completedDates: updatedDates };

    setHabits((prev) => prev.map((item) => (item._id === habit._id ? updatedHabit : item)));
    try {
      await apiRequest(`/habits/${habit._id}`, {
        method: "PUT",
        body: { completed: updatedHabit.completed, completedDates: updatedDates },
      });
    } catch {
      setHabits((prev) => prev.map((item) => (item._id === habit._id ? habit : item)));
      alert("Could not update habit.");
    }
  };

  const saveEdit = async (id) => {
    const name = editName.trim();
    if (!name) return alert("Please enter a habit name.");
    try {
      const data = await apiRequest(`/habits/${id}`, { method: "PUT", body: { name } });
      setHabits((prev) =>
        prev.map((h) =>
          h._id === id
            ? { ...h, ...data, name: data.name || name, completed: data.completed ?? h.completed, completedDates: data.completedDates ?? h.completedDates ?? [] }
            : h
        )
      );
      setEditingId(null);
      setEditName("");
      setError("");
    } catch {
      alert("Could not edit habit. Check that your backend PUT route supports updating the name.");
    }
  };

  const deleteHabit = async (id) => {
    if (!window.confirm("Are you sure you want to delete this habit?")) return;
    try {
      await apiRequest(`/habits/${id}`, { method: "DELETE" });
      setHabits((prev) => prev.filter((h) => h._id !== id));
      if (editingId === id) {
        setEditingId(null);
        setEditName("");
      }
    } catch {
      alert("Could not delete habit.");
    }
  };

  if (!token) {
    const isLogin = authMode === "login";
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand"><span>✦</span> HabitFlow</div>
          <p className="auth-eyebrow">BUILD YOUR BEST SELF</p>
          <h1>{isLogin ? "Welcome back!" : "Create your account"}</h1>
          <p className="auth-subtitle">
            {isLogin ? "Login to continue your habit journey." : "Sign up and start building better habits."}
          </p>
          <form className="auth-form" onSubmit={handleAuthSubmit}>
            {!isLogin && (
              <>
                <label>Full Name</label>
                <input required type="text" placeholder="Enter your full name" value={authForm.name}
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} />
              </>
            )}
            <label>Email Address</label>
            <input required type="email" placeholder="Enter your email" value={authForm.email}
              onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} />
            <label>Password</label>
            <input required minLength="6" type="password" placeholder="At least 6 characters" value={authForm.password}
              onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} />
            {!isLogin && (
              <>
                <label>Confirm Password</label>
                <input required minLength="6" type="password" placeholder="Confirm your password" value={authForm.confirmPassword}
                  onChange={(e) => setAuthForm({ ...authForm, confirmPassword: e.target.value })} />
              </>
            )}
            {authError && <p className="auth-error">{authError}</p>}
            <button className="auth-submit" type="submit" disabled={authLoading}>
              {authLoading ? "Please wait..." : isLogin ? "Login" : "Create Account"}
            </button>
          </form>
          <p className="auth-switch">
            {isLogin ? "Don't have an account?" : "Already have an account?"}
            <button type="button" onClick={() => { setAuthMode(isLogin ? "signup" : "login"); setAuthError(""); }}>
              {isLogin ? "Sign up" : "Login"}
            </button>
          </p>
        </div>
      </div>
    );
  }

  const totalHabits = habits.length;
  const completedHabits = habits.filter((h) => h.completed).length;
  const progress = totalHabits ? Math.round((completedHabits / totalHabits) * 100) : 0;
  const showProgress = activeTab === "Home" || activeTab === "Progress";
  const showHabits = activeTab === "Home" || activeTab === "My Habits";
  const initial = (profile.name || "M").charAt(0).toUpperCase();

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthTitle = calendarMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const calendarDays = Array.from({ length: Math.ceil((firstWeekday + daysInMonth) / 7) * 7 }, (_, i) => {
    const day = i - firstWeekday + 1;
    if (day < 1 || day > daysInMonth) return null;
    const dateString = getDateString(new Date(year, month, day));
    const completedCount = habits.filter((h) => (h.completedDates || []).includes(dateString)).length;
    return { day, dateString, completedCount, isToday: dateString === today };
  });

  const selectedDateHabits = habits.filter((h) => (h.completedDates || []).includes(selectedDate));
  const selectedDateLabel = new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });

  const stats = [
    { icon: "✦", cls: "purple", label: "Total Habits", value: totalHabits, sub: "Your daily goals" },
    { icon: "✓", cls: "green", label: "Completed", value: completedHabits, sub: "Great work today!" },
    { icon: "◷", cls: "pink", label: "Remaining", value: totalHabits - completedHabits, sub: "Keep moving forward" },
    { icon: "★", cls: "yellow", label: "Daily Progress", value: `${progress}%`, sub: "Today's achievement" },
  ];

  const titles = { Home: "My Dashboard", "My Habits": "My Habits", Progress: "Your Progress", Profile: "My Profile" };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><div className="brand-icon">✦</div><span>HabitFlow</span></div>
        <p className="menu-label">MENU</p>
        <nav>
          {NAV_ITEMS.map((item) => (
            <button key={item.name} type="button"
              className={`nav-item ${activeTab === item.name ? "active" : ""}`}
              onClick={() => setActiveTab(item.name)}>
              <span className="nav-icon">{item.icon}</span>{item.name}
            </button>
          ))}
        </nav>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="top-date">{now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
            <h2>{titles[activeTab] || "My Dashboard"}</h2>
          </div>
          <div className="account-menu-wrap">
            <button className="user-avatar account-trigger" type="button"
              onClick={() => setShowAccountMenu((v) => !v)} aria-label="Open account menu">
              {initial} ▾
            </button>
            {showAccountMenu && (
              <div className="account-dropdown">
                <div className="account-dropdown-user">
                  <strong>{profile.name || "My User"}</strong>
                  <small>{profile.email}</small>
                </div>
                <button type="button" onClick={() => { setActiveTab("Profile"); setShowAccountMenu(false); }}>My Profile</button>
                <button type="button" className="logout-option" onClick={handleLogout}>Logout</button>
              </div>
            )}
          </div>
        </header>

        {activeTab === "Profile" ? (
          <section className="profile-page">
            <div className="profile-banner">
              <div className="profile-avatar">{initial}</div>
              <div>
                <span className="welcome-tag">YOUR ACCOUNT</span>
                <h1>{profile.name || "My User"}</h1>
                <p>Manage your personal information</p>
              </div>
            </div>
            <div className="panel profile-panel">
              <div className="section-heading">
                <div><h3>Personal Information</h3><p>Your profile details</p></div>
                {!isEditingProfile && (
                  <button className="profile-edit-button" type="button"
                    onClick={() => { setProfileForm(profile); setProfileError(""); setIsEditingProfile(true); }}>
                    ✎ Edit Profile
                  </button>
                )}
              </div>
              {profileLoading ? (
                <p className="empty-message">Loading profile...</p>
              ) : isEditingProfile ? (
                <form className="profile-form" onSubmit={saveProfile}>
                  <label htmlFor="profile-name">Full Name</label>
                  <input id="profile-name" type="text" value={profileForm.name} placeholder="Enter your name"
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} />
                  <label htmlFor="profile-email">Email Address</label>
                  <input id="profile-email" type="email" value={profileForm.email} placeholder="Enter your email"
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} />
                  {profileError && <p className="error-message">{profileError}</p>}
                  <div className="profile-actions">
                    <button type="submit" disabled={profileSaving}>{profileSaving ? "Saving..." : "Save Changes"}</button>
                    <button type="button" className="profile-cancel-button"
                      onClick={() => { setProfileForm(profile); setProfileError(""); setIsEditingProfile(false); }}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="profile-details">
                  {profileError && <p className="error-message">{profileError}</p>}
                  <div className="profile-detail-row">
                    <span className="profile-detail-icon">👤</span>
                    <div><small>Full Name</small><strong>{profile.name || "My User"}</strong></div>
                  </div>
                  <div className="profile-detail-row">
                    <span className="profile-detail-icon">✉</span>
                    <div><small>Email Address</small><strong>{profile.email || "Not added yet"}</strong></div>
                  </div>
                  <p className="profile-note">Your profile information is saved securely in your Habit Tracker database.</p>
                </div>
              )}
            </div>
          </section>
        ) : (
          <>
            {activeTab === "Home" && (
              <section className="welcome-card">
                <div>
                  <span className="welcome-tag">YOUR DAILY JOURNEY ✨</span>
                  <h1>Make today count!</h1>
                  <p>Build better habits, one day at a time.</p>
                </div>
                <div className="welcome-art">🌷</div>
              </section>
            )}

            {showProgress && (
              <>
                <section className="stats-grid">
                  {stats.map((s) => (
                    <div className="stat-card" key={s.label}>
                      <div className={`stat-icon ${s.cls}`}>{s.icon}</div>
                      <p>{s.label}</p>
                      <h2>{s.value}</h2>
                      <small>{s.sub}</small>
                    </div>
                  ))}
                </section>

                <section className="content-grid">
                  <div className="panel progress-panel">
                    <div className="section-heading">
                      <div><h3>Daily Progress</h3><p>Your progress for today</p></div>
                      <span className="today-badge">Today</span>
                    </div>
                    <div className="progress-content">
                      <div className="progress-circle"
                        style={{ background: `conic-gradient(#0f766e ${progress}%, #dcebe8 ${progress}% 100%)` }}>
                        <div className="progress-inner"><strong>{progress}%</strong><small>Completed</small></div>
                      </div>
                      <div className="progress-info">
                        <h3>{completedHabits} of {totalHabits}</h3>
                        <p>Habits completed</p>
                        <span>Every little step matters! 💜</span>
                      </div>
                    </div>
                  </div>

                  <div className="focus-card">
                    <div className="focus-card-icon">✦</div>
                    <div>
                      <h3>Today's Focus</h3>
                      <p>
                        {totalHabits === 0
                          ? "Add your first habit and start building a better routine."
                          : completedHabits === totalHabits
                          ? "Amazing! You completed all your habits today."
                          : `You have ${totalHabits - completedHabits} habit(s) left. One small step at a time!`}
                      </p>
                    </div>
                  </div>

                  <div className="panel weekly-panel">
                    <div className="section-heading">
                      <div><h3>Habit Calendar</h3><p>Track your completed habits by date</p></div>
                      <span>📅</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "18px 0 14px" }}>
                      <button type="button" aria-label="Previous month"
                        onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}
                        style={{ border: "1px solid #d8e4e9", borderRadius: "9px", background: "#fff", padding: "7px 12px", cursor: "pointer", color: "#0f766e" }}>‹</button>
                      <strong style={{ color: "#172b4d" }}>{monthTitle}</strong>
                      <button type="button" aria-label="Next month" disabled={isCurrentMonth}
                        onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}
                        style={{ border: "1px solid #d8e4e9", borderRadius: "9px", background: "#fff", padding: "7px 12px", cursor: "pointer", color: "#0f766e", opacity: isCurrentMonth ? 0.4 : 1 }}>›</button>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: "6px", textAlign: "center" }}>
                      {WEEKDAYS.map((d) => <small key={d} style={{ color: "#64748b", fontWeight: 600, padding: "5px 0" }}>{d}</small>)}
                      {calendarDays.map((day, idx) => day ? (
                        <button type="button" key={day.dateString} onClick={() => setSelectedDate(day.dateString)}
                          title={day.completedCount ? `${day.completedCount} habit(s) completed` : "No habits completed"}
                          style={{
                            minWidth: 0, minHeight: "39px", borderRadius: "10px",
                            border: selectedDate === day.dateString ? "2px solid #0f766e" : day.isToday ? "1px solid #62b8aa" : "1px solid transparent",
                            background: day.completedCount ? "#e6f4f1" : selectedDate === day.dateString ? "#f0fdfa" : "#f8fafc",
                            color: day.completedCount ? "#0f766e" : "#334155",
                            fontWeight: day.completedCount || day.isToday ? 700 : 500, cursor: "pointer",
                          }}>
                          {day.day}
                          {day.completedCount > 0 && <span style={{ display: "block", width: "5px", height: "5px", borderRadius: "50%", background: "#0f766e", margin: "2px auto 0" }} />}
                        </button>
                      ) : <span key={`blank-${idx}`} />)}
                    </div>
                    <div style={{ marginTop: "18px", padding: "13px", borderRadius: "12px", background: "#f8f6fd" }}>
                      <strong style={{ color: "#172b4d", fontSize: "13px" }}>{selectedDateLabel}</strong>
                      {selectedDateHabits.length ? (
                        <div style={{ marginTop: "9px" }}>
                          <p style={{ color: "#64748b", fontSize: "12px", marginBottom: "7px" }}>{selectedDateHabits.length} habit(s) completed</p>
                          {selectedDateHabits.map((h) => <p key={h._id} style={{ color: "#334155", fontSize: "13px", margin: "5px 0" }}>✓ {h.name}</p>)}
                        </div>
                      ) : (
                        <p style={{ color: "#64748b", fontSize: "12px", marginTop: "7px" }}>No completed habits recorded for this date.</p>
                      )}
                    </div>
                  </div>
                </section>
              </>
            )}

            {showHabits && (
              <section className="panel habits-panel" id="habits">
                <div className="section-heading">
                  <div><h3>{activeTab === "Home" ? "Today's Habits" : "My Habits"}</h3><p>Manage your daily routine</p></div>
                  <span className="habit-count">{totalHabits} Habits</span>
                </div>
                <form className="add-habit-form" onSubmit={addHabit}>
                  <input type="text" placeholder="Enter a new habit..." value={newHabit}
                    onChange={(e) => setNewHabit(e.target.value)} />
                  <button type="submit">+ Add Habit</button>
                </form>
                {error && <p className="error-message">{error}</p>}
                {loading ? (
                  <p className="empty-message">Loading your habits...</p>
                ) : habits.length === 0 ? (
                  <div className="empty-message"><span>🌱</span><h3>No habits yet!</h3><p>Add your first habit and start your journey.</p></div>
                ) : (
                  <div className="habit-list">
                    {habits.map((habit, index) => (
                      <div className="habit-item" key={habit._id}>
                        <button type="button" aria-label="Toggle habit completion"
                          className={`check-button ${habit.completed ? "checked" : ""}`}
                          onClick={() => toggleHabit(habit)}>
                          {habit.completed ? "✓" : ""}
                        </button>
                        <div className="habit-details">
                          {editingId === habit._id ? (
                            <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} />
                          ) : (
                            <h4 className={habit.completed ? "completed-text" : ""}>{habit.name}</h4>
                          )}
                          <p>{(habit.completedDates || []).length} day(s) completed</p>
                        </div>
                        <span className="habit-number">#{index + 1}</span>
                        {editingId === habit._id ? (
                          <>
                            <button type="button" className="edit-button" onClick={() => saveEdit(habit._id)}>Save</button>
                            <button type="button" className="delete-button" onClick={() => { setEditingId(null); setEditName(""); }}>✕</button>
                          </>
                        ) : (
                          <button type="button" className="edit-button"
                            onClick={() => { setEditingId(habit._id); setEditName(habit.name); }}>✎</button>
                        )}
                        <button type="button" className="delete-button" aria-label="Delete habit"
                          onClick={() => deleteHabit(habit._id)}>×</button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        <nav className="mobile-nav">
          {NAV_ITEMS.map((item) => (
            <button key={item.name} type="button"
              className={activeTab === item.name ? "mobile-active" : ""}
              onClick={() => setActiveTab(item.name)}>
              <span>{item.icon}</span><small>{item.name}</small>
            </button>
          ))}
        </nav>
      </main>
    </div>
  );
}