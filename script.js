(() => {
  "use strict";

  // This must match the port used by Uvicorn.
  const API_BASE = "https://mental-health-score-predictor-bexb.onrender.com";
  const form = document.getElementById("predict-form");
  const submitBtn = document.getElementById("submit-btn");
  const resetBtn = document.getElementById("reset-btn");
  const errorRetryBtn = document.getElementById("error-retry-btn");

  const stateIdle = document.getElementById("state-idle");
  const stateLoading = document.getElementById("state-loading");
  const stateResult = document.getElementById("state-result");
  const stateError = document.getElementById("state-error");

  const scoreNumberEl = document.getElementById("score-number");
  const scoreBandEl = document.getElementById("score-band");
  const scoreContextEl = document.getElementById("score-context");
  const gaugeFill = document.getElementById("gauge-fill");
  const errorLabelEl = document.getElementById("error-label");
  const errorCopyEl = document.getElementById("error-copy");

  const segGroup = document.getElementById("stress_level_group");
  // HTML uses lowercase id="stress_level". IDs are case-sensitive.
  const stressHiddenInput = document.getElementById("stress_level");

  const GAUGE_ARC_LENGTH = 314;

  const fieldIdMap = {
    Age: "age",
    Gender: "gender",
    Country: "country",
    Academic_Level: "academic_level",
    Most_Used_Platform: "most_used_platform",
    Purpose_Of_Use: "purpose_of_use",
    Avg_Daily_Usage_Hours: "avg_daily_usage_hours",
    Daily_Unlocks: "daily_unlocks",
    Study_Hours: "study_hours",
    Physical_Activity_Hours: "physical_activity_hours",
    Sleep_Hours_Per_Night: "sleep_hours_per_night",
    Stress_Level: "stress_level"
  };

  // Fail early with a useful message if an HTML id is accidentally changed.
  const requiredElements = {
    form, submitBtn, resetBtn, errorRetryBtn,
    stateIdle, stateLoading, stateResult, stateError,
    scoreNumberEl, scoreBandEl, scoreContextEl, gaugeFill,
    errorLabelEl, errorCopyEl, segGroup, stressHiddenInput
  };

  const missingElements = Object.entries(requiredElements)
    .filter(([, element]) => !element)
    .map(([name]) => name);

  if (missingElements.length) {
    console.error("Missing required HTML elements:", missingElements.join(", "));
    return;
  }

  function drawTicks() {
    document.querySelectorAll(".gauge-ticks").forEach((group) => {
      group.innerHTML = "";
      const cx = 120;
      const cy = 140;
      const outerRadius = 100;
      const innerRadius = 90;

      for (let i = 0; i <= 10; i += 2) {
        const angle = Math.PI - (i / 10) * Math.PI;
        const x1 = cx + outerRadius * Math.cos(angle);
        const y1 = cy - outerRadius * Math.sin(angle);
        const x2 = cx + innerRadius * Math.cos(angle);
        const y2 = cy - innerRadius * Math.sin(angle);

        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", x1.toFixed(1));
        line.setAttribute("y1", y1.toFixed(1));
        line.setAttribute("x2", x2.toFixed(1));
        line.setAttribute("y2", y2.toFixed(1));
        group.appendChild(line);
      }
    });
  }

  function fieldWrapper(input) {
    return input ? input.closest(".field") : null;
  }

  function setFieldError(input, message) {
    const wrapper = fieldWrapper(input);
    if (!wrapper) return;

    wrapper.classList.add("field-error");
    const messageElement = wrapper.querySelector(".error-msg");
    if (messageElement) messageElement.textContent = message;
  }

  function clearFieldError(input) {
    const wrapper = fieldWrapper(input);
    if (!wrapper) return;

    wrapper.classList.remove("field-error");
    const messageElement = wrapper.querySelector(".error-msg");
    if (messageElement) messageElement.textContent = "";
  }

  function clearAllErrors() {
    form.querySelectorAll(".field").forEach((field) => {
      field.classList.remove("field-error");
    });
    form.querySelectorAll(".error-msg").forEach((message) => {
      message.textContent = "";
    });
  }

  function validate(payload) {
    const errors = [];

    const numericChecks = [
      ["Age", 10, 100, true],
      ["Avg_Daily_Usage_Hours", 0, 24, false],
      ["Daily_Unlocks", 0, Infinity, true],
      ["Study_Hours", 0, 24, false],
      ["Physical_Activity_Hours", 0, 24, false],
      ["Sleep_Hours_Per_Night", 0, 24, false]
    ];

    numericChecks.forEach(([key, min, max, integerRequired]) => {
      const input = document.getElementById(fieldIdMap[key]);
      const value = payload[key];

      if (!Number.isFinite(value)) {
        errors.push([input, "Enter a valid number."]);
      } else if (value < min || value > max) {
        errors.push([input, `Value must be between ${min} and ${max === Infinity ? "unlimited" : max}.`]);
      } else if (integerRequired && !Number.isInteger(value)) {
        errors.push([input, "Enter a whole number."]);
      }
    });

    ["Gender", "Country", "Academic_Level", "Most_Used_Platform", "Purpose_Of_Use"]
      .forEach((key) => {
        const input = document.getElementById(fieldIdMap[key]);
        if (!payload[key] || String(payload[key]).trim() === "") {
          errors.push([input, "This field is required."]);
        }
      });

    if (!payload.Stress_Level) {
      errors.push([stressHiddenInput, "Pick a stress level."]);
    }

    return errors;
  }

  function collectPayload() {
    const formData = new FormData(form);

    const numberValue = (name, parser) => {
      const rawValue = formData.get(name);
      if (rawValue === null || String(rawValue).trim() === "") return NaN;
      return parser(rawValue);
    };

    return {
      Age: numberValue("age", (value) => Number(value)),
      Gender: formData.get("gender") || "",
      Country: String(formData.get("country") || "").trim(),
      Academic_Level: formData.get("academic_level") || "",
      Most_Used_Platform: formData.get("most_used_platform") || "",
      Purpose_Of_Use: formData.get("purpose_of_use") || "",
      Avg_Daily_Usage_Hours: numberValue("avg_daily_usage_hours", (value) => Number(value)),
      Daily_Unlocks: numberValue("daily_unlocks", (value) => Number(value)),
      Study_Hours: numberValue("study_hours", (value) => Number(value)),
      Physical_Activity_Hours: numberValue("physical_activity_hours", (value) => Number(value)),
      Sleep_Hours_Per_Night: numberValue("sleep_hours_per_night", (value) => Number(value)),
      Stress_Level: formData.get("stress_level") || ""
    };
  }

  function showState(name) {
    const states = {
      idle: stateIdle,
      loading: stateLoading,
      result: stateResult,
      error: stateError
    };

    Object.values(states).forEach((element) => {
      element.hidden = true;
    });

    if (states[name]) states[name].hidden = false;
  }

  function setSubmitting(isSubmitting) {
    submitBtn.disabled = isSubmitting;
    submitBtn.classList.toggle("loading", isSubmitting);
  }

  function bandFor(score) {
    if (score < 4) {
      return {
        label: "Signal: strained",
        context: "Your responses suggest elevated strain right now. Small shifts in sleep or screen time can go a long way."
      };
    }
    if (score < 7) {
      return {
        label: "Signal: balanced",
        context: "Your rhythm looks fairly steady, with some room to recover and reset."
      };
    }
    return {
      label: "Signal: strong",
      context: "Your habits point to a well-supported, resilient baseline. Keep it up."
    };
  }

  function renderResult(score) {
    if (!Number.isFinite(score)) {
      renderError("Unexpected response", "The API returned an invalid score.");
      return;
    }

    const clampedScore = Math.max(0, Math.min(10, score));
    const { label, context } = bandFor(clampedScore);

    scoreNumberEl.textContent = clampedScore.toFixed(2);
    scoreBandEl.textContent = label;
    scoreContextEl.textContent = context;

    gaugeFill.style.transition = "none";
    gaugeFill.style.strokeDashoffset = String(GAUGE_ARC_LENGTH);

    showState("result");

    requestAnimationFrame(() => {
      gaugeFill.style.transition = "";
      const offset = GAUGE_ARC_LENGTH * (1 - clampedScore / 10);
      gaugeFill.style.strokeDashoffset = String(offset);
    });
  }

  function renderError(label, copy) {
    errorLabelEl.textContent = label;
    errorCopyEl.textContent = copy;
    showState("error");
  }

  function applyServerValidationErrors(detail) {
    if (!Array.isArray(detail)) return false;

    let matched = false;

    detail.forEach((error) => {
      const location = Array.isArray(error.loc) ? error.loc : [];
      const field = location[location.length - 1];
      const inputId = fieldIdMap[field];
      const input = inputId ? document.getElementById(inputId) : null;

      if (input) {
        setFieldError(input, error.msg || "Invalid value.");
        matched = true;
      }
    });

    return matched;
  }

  async function readErrorMessage(response) {
    const body = await response.json().catch(() => null);

    if (body && Array.isArray(body.detail)) {
      const matched = applyServerValidationErrors(body.detail);
      return matched
        ? "The API rejected one or more fields. Please check the highlighted inputs."
        : "The API rejected the submitted data. Please review your inputs.";
    }

    if (body && typeof body.detail === "string") return body.detail;
    if (body && typeof body.message === "string") return body.message;

    return `The API returned HTTP ${response.status}.`;
  }

  segGroup.querySelectorAll(".seg-btn").forEach((button) => {
    button.addEventListener("click", () => {
      segGroup.querySelectorAll(".seg-btn").forEach((item) => {
        item.classList.remove("active");
        item.setAttribute("aria-pressed", "false");
      });

      button.classList.add("active");
      button.setAttribute("aria-pressed", "true");
      stressHiddenInput.value = button.dataset.value || "";
      clearFieldError(stressHiddenInput);
    });
  });

  form.querySelectorAll("input, select").forEach((element) => {
    element.addEventListener("input", () => clearFieldError(element));
    element.addEventListener("change", () => clearFieldError(element));
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearAllErrors();

    const payload = collectPayload();
    const clientErrors = validate(payload);

    if (clientErrors.length) {
      clientErrors.forEach(([input, message]) => setFieldError(input, message));
      const firstInput = clientErrors[0][0];
      if (firstInput && typeof firstInput.focus === "function") firstInput.focus();
      return;
    }

    setSubmitting(true);
    showState("loading");

    try {
      const response = await fetch(`${API_BASE}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const message = await readErrorMessage(response);
        renderError(
          response.status === 422 ? "Check your inputs" : "Prediction failed",
          message
        );
        return;
      }

      const data = await response.json();
      const score = data.predicted_mental_health_score;

      if (typeof score !== "number" || !Number.isFinite(score)) {
        renderError(
          "Unexpected response",
          "The API responded, but predicted_mental_health_score was missing or invalid."
        );
        return;
      }

      renderResult(score);
    } catch (error) {
      console.error("Prediction request failed:", error);
      renderError(
        "Can't reach the server",
        `Could not connect to ${API_BASE}. Check that FastAPI is running on port 8000 and that this page can access it.`
      );
    } finally {
      setSubmitting(false);
    }
  });

  function resetResultPanel() {
    showState("idle");
    clearAllErrors();
    gaugeFill.style.strokeDashoffset = String(GAUGE_ARC_LENGTH);
  }

  resetBtn.addEventListener("click", resetResultPanel);
  errorRetryBtn.addEventListener("click", resetResultPanel);

  drawTicks();
  showState("idle");
})();
