// ===== Email booking =====
// When a client clicks "Book your appointment", this emails Reem the request
// details plus an "Add to Outlook calendar" link with the appointment pre-filled.
// The client stays on the page and sees a confirmation message — nothing opens
// or redirects.
//
// NOTE: script.js has an older submit handler that copies the request and opens
// Instagram. This file stops that handler from running (see "Take over the
// submit" below) so script.js itself doesn't have to be edited. The price
// estimate and everything else in script.js still work as before.
//
// Uses FormSubmit (https://formsubmit.co) — free, no account or server needed.
// The FIRST time the form is submitted, FormSubmit emails BOOKING_EMAIL an
// "Activate Form" link. Click it once, and every request after that is delivered.

const BOOKING_EMAIL = "gelxreem@gmail.com";

// Calendar settings (easy to edit)
const APPOINTMENT_HOURS = 2;                 // length of the calendar event
const TIME_OF_DAY_START = {                  // start hour used for each "Time of day" choice
  "Morning": 10,
  "Afternoon": 13,
  "Evening": 17
};
const LOCATION = "Blacksburg, VA";

(function () {
  const form = document.getElementById("booking");
  if (!form) return;

  const toast = document.getElementById("toast");
  const button = form.querySelector('button[type="submit"]');
  const checked = name => (form.querySelector('[name="' + name + '"]:checked') || {}).value || "";
  const field = name => form.querySelector('[name="' + name + '"]').value.trim();

  function showMessage(text, isError) {
    if (!toast) return;
    toast.className = "toast show" + (isError ? " err" : "");
    toast.textContent = text;
  }

  // Builds an Outlook "new event" link with the appointment info filled in
  function outlookLink(title, details, date, timeOfDay) {
    const params = new URLSearchParams({
      path: "/calendar/action/compose",
      rru: "addevent",
      subject: title,
      body: details,
      location: LOCATION
    });
    if (date) {
      const [y, m, d] = date.split("-").map(Number);
      const hour = TIME_OF_DAY_START[timeOfDay];
      if (hour !== undefined) {
        const start = new Date(y, m - 1, d, hour);
        const end = new Date(y, m - 1, d, hour + APPOINTMENT_HOURS);
        params.set("startdt", start.toISOString());
        params.set("enddt", end.toISOString());
      } else {
        // No time of day picked: all-day placeholder on that date
        params.set("startdt", date);
        params.set("enddt", date);
        params.set("allday", "true");
      }
    }
    return "https://outlook.live.com/calendar/0/deeplink/compose?" + params.toString();
  }

  // Take over the submit: this runs before script.js's handler and stops it,
  // so Instagram never opens.
  document.addEventListener("submit", async e => {
    if (e.target !== form) return;
    e.preventDefault();
    e.stopPropagation();

    const name = field("name");
    if (!name || !checked("length") || !checked("shape")) {
      showMessage("Add your name, a length, and a shape so Reem can plan your set.", true);
      return;
    }

    const addons = [...form.querySelectorAll('[name="addon"]:checked')].map(a => a.value);
    const estimate = document.getElementById("estimate");
    const date = field("date");
    const time = field("time");

    const info = {
      "Name": name,
      "Length": checked("length"),
      "Shape": checked("shape"),
      "Add-ons": addons.length ? addons.join(", ") : "None",
      "Preferred date": date || "No preference",
      "Time of day": time || "No preference",
      "Design details": field("details") || "—",
      "Estimate from site": estimate ? estimate.textContent : ""
    };

    const title = "Nails: " + name + " (" + info.Length + " " + info.Shape + ")";
    const details = Object.entries(info).map(([k, v]) => k + ": " + v).join("\n");

    const data = Object.assign({
      _subject: "New booking request from " + name,
      _template: "table",
      _captcha: "false"
    }, info, {
      "Add to Outlook calendar": outlookLink(title, details, date, time),
      "Submitted": new Date().toLocaleString()
    });

    const buttonText = button ? button.textContent : "";
    if (button) { button.disabled = true; button.textContent = "Sending…"; }
    showMessage("Sending your request…");

    try {
      const res = await fetch("https://formsubmit.co/ajax/" + encodeURIComponent(BOOKING_EMAIL), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(data)
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || String(result.success) !== "true") throw new Error(result.message || res.status);

      form.reset();
      form.dispatchEvent(new Event("change")); // resets the price estimate
      showMessage("Thanks " + name + "! Your request was sent to Reem. She'll reach out to confirm your appointment.");
    } catch (err) {
      console.error("Booking email failed:", err);
      showMessage("Sorry, your request didn't go through. Please try again, or DM @gelxreem on Instagram.", true);
    } finally {
      if (button) { button.disabled = false; button.textContent = buttonText; }
    }
  }, true);
})();
