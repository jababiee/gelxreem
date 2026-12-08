const BOOKING_EMAIL = "gelxreem@gmail.com";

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

    // One-click "Add to Outlook calendar" link, included in the email Reem receives.
    const dateVal = form.querySelector('[name="date"]').value;
    const timeVal = form.querySelector('[name="time"]').value;
    const startHour = { Morning: 10, Afternoon: 14, Evening: 18 }[timeVal] || 12;
    let calendarLink = "No date chosen";
    if (dateVal) {
      const pad = n => String(n).padStart(2, "0");
      const [y, m, d] = dateVal.split("-").map(Number);
      const start = y + "-" + pad(m) + "-" + pad(d) + "T" + pad(startHour) + ":00:00";
      const end = y + "-" + pad(m) + "-" + pad(d) + "T" + pad(startHour + 3) + ":00:00";
      calendarLink = "https://outlook.office.com/calendar/0/deeplink/compose?" + new URLSearchParams({
        path: "/calendar/action/compose",
        rru: "addevent",
        subject: "Nails: " + name + " (" + checked("length") + " " + checked("shape") + ")",
        startdt: start,
        enddt: end,
        body: "Add-ons: " + (addons.length ? addons.join(", ") : "None") +
              "\nTime of day: " + (timeVal || "No preference") +
              "\nDesign: " + (form.querySelector('[name="details"]').value.trim() || "—")
      }).toString();
    }

    const data = {
      _subject: "New booking request from " + name,
      _template: "table",
      _captcha: "false",
      "Name": name,
      "Length": checked("length"),
      "Shape": checked("shape"),
      "Add-ons": addons.length ? addons.join(", ") : "None",
      "Preferred date": dateVal || "No preference",
      "Time of day": timeVal || "No preference",
      "Add to Outlook calendar": calendarLink,
      "Design details (starting at +$5)": form.querySelector('[name="details"]').value.trim() || "—",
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
