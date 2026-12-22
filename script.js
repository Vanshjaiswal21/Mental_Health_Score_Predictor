const API_URL = "http://127.0.0.https://mental-health-score-predictor-lvji.onrender.com:8000/predict";

const OPTIONS = {
  gender: ["Male", "Female"],
  academic_level: ["High School", "Undergraduate", "Graduate"],
  most_used_platform: ["Facebook", "LinkedIn", "Instagram", "Snapchat", "Twitter", "YouTube", "TikTok", "LINE", "KakaoTalk", "VKontakte", "WhatsApp", "WeChat"],
  purpose_of_use: ["Networking", "Education", "Entertainment", "News"],
  stress_level: ["Low", "Medium", "High", "Very High"],
};
const COUNTRIES = ["India", "USA", "Canada", "Australia", "UK", "Germany", "Mexico", "Turkey", "France", "Other"];
const NUMBERS = ["age", "avg_daily_usage_hours", "daily_unlocks", "study_hours", "physical_activity_hours", "sleep_hours_per_night"];

const form = document.getElementById("form");
const button = document.getElementById("submit");
const result = document.getElementById("result");

for (const [name, values] of Object.entries(OPTIONS)) {
  form.elements[name].add(new Option("Select", ""));
  values.forEach(v => form.elements[name].add(new Option(v, v)));
}
COUNTRIES.forEach(c => document.getElementById("countries").append(new Option(c)));

function show(state, score, title, message) {
  result.dataset.state = state;
  document.getElementById("score").textContent = score;
  // Ring fill: share of 10 (kept within 0-100% for drawing only).
  result.style.setProperty("--fill", `${Math.min(100, Math.max(0, Number(score) * 10 || 0))}%`);
  document.getElementById("title").textContent = title;
  document.getElementById("message").textContent = message;
}

function setError(field, text) {
  field.parentElement.querySelector(".error")?.remove();
  field.setAttribute("aria-invalid", Boolean(text));
  if (!text) return;
  const note = document.createElement("span");
  note.className = "error";
  note.textContent = text;
  field.parentElement.append(note);
}

function check(field) {
  const v = field.validity;
  let text = "";
  if (!field.value.trim()) text = "This field is required.";
  else if (v.rangeUnderflow) text = `Enter ${field.min} or more.`;
  else if (v.rangeOverflow) text = `Enter ${field.max} or less.`;
  else if (v.stepMismatch) text = "Enter a whole number.";
  setError(field, text);
  return !text;
}

// If any input changes, the old score no longer applies.
form.addEventListener("input", e => {
  if (e.target.hasAttribute("aria-invalid")) setError(e.target, "");
  if (result.dataset.state !== "loading") show("idle", "?", "Ready when you are", "Select “Predict score” to see the result.");
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (button.disabled) return;

  const fields = [...form.querySelectorAll("input, select")];
  const invalid = fields.filter(f => !check(f));
  if (invalid.length) {
    invalid[0].focus();
    show("error", "!", "Check the form", "Fix the highlighted fields and try again.");
    return;
  }

  const data = Object.fromEntries(new FormData(form));
  NUMBERS.forEach(key => (data[key] = Number(data[key])));
  data.country = data.country.trim();
  // Match the exact spelling the backend expects (e.g. "india" -> "India").
  data.country = COUNTRIES.find(c => c.toLowerCase() === data.country.toLowerCase()) ?? data.country;

  button.disabled = true;
  button.textContent = "Predicting…";
  show("loading", "", "Calculating your score", "This usually takes a moment.");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);

    if (response.status === 422 && Array.isArray(body?.detail)) {
      body.detail.forEach(d => {
        const field = form.elements[d.loc.at(-1)];
        if (field) setError(field, d.msg);
      });
      const lines = body.detail.map(d => `${d.loc.at(-1)}: ${d.msg}`).join("\n");
      show("error", "!", "The server rejected some values", lines);
    } else if (!response.ok) {
      show("error", "!", `Server error (${response.status})`, "Check the uvicorn terminal for details, then try again.");
    } else if (typeof body?.predicted_mental_health_score !== "number") {
      show("error", "!", "Unexpected response", "The server did not return a score.");
    } else {
      show("success", body.predicted_mental_health_score.toFixed(2), "Predicted mental health score", `Your score is ${body.predicted_mental_health_score.toFixed(2)} out of 10. Change any value to try another scenario.`);
    }
  } catch (error) {
    show("error", "!",
      error.name === "AbortError" ? "The request timed out" : "Could not reach the API",
      "Make sure “uvicorn main:app --reload” is running at http://127.0.0.1:8000. If the terminal shows an error, fix it and try again.");
  } finally {
    clearTimeout(timer);
    button.disabled = false;
    button.textContent = "Predict score";
    if (window.innerWidth <= 800) result.scrollIntoView({ behavior: "smooth" });
  }
});

// Live "24 hours" bar
const DAY = [["sleep_hours_per_night", "Sleep"], ["study_hours", "Study"], ["avg_daily_usage_hours", "Phone"], ["physical_activity_hours", "Activity"]];
const segments = document.querySelectorAll(".bar i");
const legend = document.getElementById("legend");

function drawDay() {
  const hours = DAY.map(([name]) => Math.max(0, Number(form.elements[name].value) || 0));
  const total = hours.reduce((a, b) => a + b, 0);
  legend.replaceChildren(...DAY.map(([, label], i) => {
    segments[i].style.width = `${(hours[i] / Math.max(24, total)) * 100}%`;
    const item = document.createElement("span");
    item.textContent = `${label} ${+hours[i].toFixed(1)}h`;
    return item;
  }));
  if (total > 24) legend.append(`Total is ${+total.toFixed(1)}h, so some activities overlap or need checking.`);
}
form.addEventListener("input", drawDay);
drawDay();

document.getElementById("sample").addEventListener("click", () => {
  const sample = { age: 20, gender: "Female", country: "India", academic_level: "Undergraduate", most_used_platform: "Instagram", purpose_of_use: "Entertainment", avg_daily_usage_hours: 4.5, daily_unlocks: 80, study_hours: 5, physical_activity_hours: 1, sleep_hours_per_night: 7, stress_level: "Medium" };
  for (const [name, value] of Object.entries(sample)) {
    form.elements[name].value = value;
    form.elements[name].dispatchEvent(new Event("input", { bubbles: true }));
  }
});
