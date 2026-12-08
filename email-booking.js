// ===== Email booking =====
// When a client clicks "Book your appointment", this emails Reem:
//   - all the appointment details
//   - an "Add to Google Calendar" link with the appointment pre-filled
//   - any inspo pictures the client attached
// The client stays on the page and sees a confirmation message. Nothing opens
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

// Picture settings
const MAX_PHOTOS = 3;
const PHOTO_MAX_SIDE = 1600;                 // big phone photos are shrunk to this many pixels
const MAX_TOTAL_MB = 8;

(function () {
  const form = document.getElementById("booking");
  if (!form) return;

  const toast = document.getElementById("toast");
  const button = form.querySelector('button[type="submit"]');
  const photoInput = document.getElementById("photos");
  const photoList = document.getElementById("photo-list");
  const checked = name => (form.querySelector('[name="' + name + '"]:checked') || {}).value || "";
  const field = name => form.querySelector('[name="' + name + '"]').value.trim();

  function showMessage(text, isError) {
    if (!toast) return;
    toast.className = "toast show" + (isError ? " err" : "");
    toast.textContent = text;
  }

  // ----- Picture picker: keep at most MAX_PHOTOS and list the chosen files -----
  function photos() { return photoInput ? [...photoInput.files] : []; }
  function listPhotos() {
    if (!photoList) return;
    const files = photos();
    photoList.textContent = files.length ? "Attached: " + files.map(f => f.name).join(", ") : "";
  }
  if (photoInput) {
    photoInput.addEventListener("change", () => {
      if (photoInput.files.length > MAX_PHOTOS) {
        const dt = new DataTransfer();
        [...photoInput.files].slice(0, MAX_PHOTOS).forEach(f => dt.items.add(f));
        photoInput.files = dt.files;
        showMessage("You can attach up to " + MAX_PHOTOS + " pictures, so only the first " + MAX_PHOTOS + " were kept.", true);
      }
      listPhotos();
    });
  }

  // Shrinks a large photo to a smaller JPEG so it emails reliably.
  // If anything goes wrong, the original file is used.
  async function shrink(file) {
    if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
    try {
      const img = await createImageBitmap(file);
      const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(res => canvas.toBlob(res, "image/jpeg", 0.82));
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
    } catch (_) {
      return file;
    }
  }

  // ----- Google Calendar "add event" link with the appointment info filled in -----
  function googleCalendarLink(title, details, date, timeOfDay) {
    const params = new URLSearchParams({ action: "TEMPLATE", text: title, details: details, location: LOCATION });
    if (date) {
      const [y, m, d] = date.split("-").map(Number);
      const hour = TIME_OF_DAY_START[timeOfDay];
      // Google wants times like 20261215T180000Z (UTC) or 20261215 for all-day events
      const utc = dt => dt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      const day = dt => dt.getFullYear() + String(dt.getMonth() + 1).padStart(2, "0") + String(dt.getDate()).padStart(2, "0");
      if (hour !== undefined) {
        params.set("dates", utc(new Date(y, m - 1, d, hour)) + "/" + utc(new Date(y, m - 1, d, hour + APPOINTMENT_HOURS)));
      } else {
        // No time of day picked: all-day event on that date
        params.set("dates", day(new Date(y, m - 1, d)) + "/" + day(new Date(y, m - 1, d + 1)));
      }
    }
    return "https://calendar.google.com/calendar/render?" + params.toString();
  }

  // ----- Sending -----
  // Pictures can't be sent with a normal background request, so the email is
  // sent by posting a hidden copy of the form into a hidden frame. The visitor's
  // page never changes.
  const FRAME_NAME = "booking-email-frame";
  let frame = null;
  function getFrame() {
    if (!frame) {
      frame = document.createElement("iframe");
      frame.name = FRAME_NAME;
      frame.title = "Booking email";
      frame.setAttribute("aria-hidden", "true");
      frame.style.display = "none";
      document.body.appendChild(frame);
    }
    return frame;
  }

  function sendEmail(fields, files) {
    return new Promise((resolve, reject) => {
      const target = getFrame();
      const post = document.createElement("form");
      post.method = "POST";
      post.action = "https://formsubmit.co/" + BOOKING_EMAIL;
      post.enctype = "multipart/form-data";
      post.target = FRAME_NAME;
      post.style.display = "none";

      Object.entries(fields).forEach(([k, v]) => {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = k;
        input.value = v;
        post.appendChild(input);
      });
      if (files.length) {
        const input = document.createElement("input");
        input.type = "file";
        input.name = "attachment";
        input.multiple = true;
        const dt = new DataTransfer();
        files.forEach(f => dt.items.add(f));
        input.files = dt.files;
        post.appendChild(input);
      }

      const timer = setTimeout(() => { cleanup(); reject(new Error("timed out")); }, 60000);
      function cleanup() { clearTimeout(timer); target.onload = null; post.remove(); }
      target.onload = () => { cleanup(); resolve(); };

      document.body.appendChild(post);
      post.submit();
    });
  }

  // Without pictures, send in the background so we get FormSubmit's real answer
  // (for example, if the form still needs to be activated).
  async function sendEmailNoPhotos(fields) {
    const res = await fetch("https://formsubmit.co/ajax/" + BOOKING_EMAIL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(fields)
    });
    const result = await res.json().catch(() => ({}));
    console.log("FormSubmit answer:", result);
    if (!res.ok || String(result.success) !== "true") {
      throw new Error(result.message || ("FormSubmit returned " + res.status));
    }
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
    const chosen = photos();

    const info = {
      "Name": name,
      "Length": checked("length"),
      "Shape": checked("shape"),
      "Add-ons": addons.length ? addons.join(", ") : "None",
      "Preferred date": date || "No preference",
      "Time of day": time || "No preference",
      "Design details": field("details") || "—",
      "Estimate from site": estimate ? estimate.textContent : "",
      "Inspo pictures": chosen.length ? chosen.length + " attached" : "None"
    };

    const title = "Nails: " + name + " (" + info.Length + " " + info.Shape + ")";
    const details = Object.entries(info).map(([k, v]) => k + ": " + v).join("\n");

    const fields = Object.assign({
      _subject: "New booking request from " + name,
      _template: "table",
      _captcha: "false"
    }, info, {
      "Add to Google Calendar": googleCalendarLink(title, details, date, time),
      "Submitted": new Date().toLocaleString()
    });

    const buttonText = button ? button.textContent : "";
    if (button) { button.disabled = true; button.textContent = "Sending…"; }
    showMessage(chosen.length ? "Sending your request and pictures…" : "Sending your request…");

    try {
      const files = await Promise.all(chosen.map(shrink));
      const totalMB = files.reduce((sum, f) => sum + f.size, 0) / 1024 / 1024;
      if (totalMB > MAX_TOTAL_MB) {
        showMessage("Those pictures are too large to send. Please pick smaller ones or fewer pictures.", true);
        return;
      }

      if (files.length) {
        await sendEmail(fields, files);
      } else {
        await sendEmailNoPhotos(fields);
      }

      form.reset();
      form.dispatchEvent(new Event("change")); // resets the price estimate
      listPhotos();
      showMessage("Thanks " + name + "! Your request was sent to Reem. She'll reach out to confirm your appointment.");
    } catch (err) {
      console.error("Booking email failed:", err);
      if (/activat/i.test(err.message)) {
        showMessage("This booking form isn't activated yet. Reem: check " + BOOKING_EMAIL + " (and Spam) for the FormSubmit \"Activate Form\" email and click the button, then try again.", true);
      } else {
        showMessage("Sorry, your request didn't go through. Please try again, or DM @gelxreem on Instagram.", true);
      }
    } finally {
      if (button) { button.disabled = false; button.textContent = buttonText; }
    }
  }, true);
})();
