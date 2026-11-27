// ===== Email booking notification =====
// When a client submits the booking form, this sends Reem an email with the
// request details. It runs alongside the existing Instagram flow in script.js
// and does not change it.
//
// Uses FormSubmit (https://formsubmit.co) — free, no account or server needed.
// SETUP: replace the placeholder below with Reem's email address.
// The FIRST time the form is submitted, FormSubmit emails that address an
// "Activate Form" link. Click it once, and every request after that is delivered.

const BOOKING_EMAIL = "YOUR_EMAIL_HERE@example.com"; // <-- PLACEHOLDER: put Reem's email here

(function () {
  const form = document.getElementById("booking");
  if (!form) return;

  const checked = name => (form.querySelector('[name="' + name + '"]:checked') || {}).value || "";

  form.addEventListener("submit", () => {
    const name = form.querySelector('[name="name"]').value.trim();
    // Same required fields as script.js — don't email incomplete requests
    if (!name || !checked("length") || !checked("shape")) return;

    if (BOOKING_EMAIL.includes("YOUR_EMAIL_HERE")) {
      console.warn("email-booking.js: set BOOKING_EMAIL to send booking emails.");
      return;
    }

    const addons = [...form.querySelectorAll('[name="addon"]:checked')].map(a => a.value);
    const estimate = document.getElementById("estimate");

    const data = {
      _subject: "New booking request from " + name,
      _template: "table",
      _captcha: "false",
      "Name": name,
      "Length": checked("length"),
      "Shape": checked("shape"),
      "Add-ons": addons.length ? addons.join(", ") : "None",
      "Preferred date": form.querySelector('[name="date"]').value || "No preference",
      "Time of day": form.querySelector('[name="time"]').value || "No preference",
      "Design details": form.querySelector('[name="details"]').value.trim() || "—",
      "Estimate from site": estimate ? estimate.textContent : "",
      "Submitted": new Date().toLocaleString()
    };

    fetch("https://formsubmit.co/ajax/" + encodeURIComponent(BOOKING_EMAIL), {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(data),
      keepalive: true // keeps sending even if the Instagram tab takes focus
    })
      .then(r => r.json())
      .then(res => console.log("Booking email:", res))
      .catch(err => console.error("Booking email failed:", err));
  });
})();
