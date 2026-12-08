// ===== Booking request → email + calendar invite =====
// When a client submits the booking form, this:
//   1. builds a calendar invite (.ics) with everything from the form,
//   2. emails Reem the request with the invite and the client's inspo files attached
//      (the client gets a copy of that same email, invite and files included),
//   3. shows the client "Add to Google Calendar" / "Download invite" buttons.
//
// "Backend" = FormSubmit (https://formsubmit.co): free, no account or server needed,
// so the site still runs on GitHub Pages. The FIRST time the form is submitted,
// FormSubmit emails BOOKING_EMAIL an "Activate Form" link. Click it once, and every
// request after that is delivered.

// ===== Easy-edit settings for Reem =====
// Paste the Google Apps Script web app URL here (see README "Booking backend setup").
// When it's set, bookings go straight onto Reem's Google Calendar and inspo files
// are saved to her Drive and emailed to her. When it's empty, FormSubmit is used.
const BOOKING_ENDPOINT = "https://script.google.com/macros/s/AKfycbzbrVriIu6DzY235RPB-8VY3g31ZTUXcijCXOWuk_yOz5u2a0ktqZKr3hdnAnyhUQ8/exec";
const BOOKING_EMAIL = "gelxreem@gmail.com";   // where requests + invites are sent
const BUSINESS_NAME = "GelXReem";
const LOCATION = "Blacksburg, VA";
const TIMEZONE = "America/New_York";
const APPOINTMENT_HOURS = 2;                   // length of the calendar event
const TIME_OF_DAY_START = {                    // start time used for each "Time of day" choice
  "Morning": "10:00",
  "Afternoon": "13:00",
  "Evening": "17:00"
};
const MAX_FILES = 5;                           // inspo uploads per request
const MAX_TOTAL_MB = 10;                       // total upload size (email attachment limit)

(function () {
  const form = document.getElementById("booking");
  if (!form) return;

  const toast = document.getElementById("toast");
  const submitBtn = form.querySelector('button[type="submit"]');
  const fileInput = form.querySelector('[name="inspo"]');
  const fileList = document.getElementById("inspo-list");
  const dateInput = form.querySelector('[name="date"]');

  const checked = name => (form.querySelector('[name="' + name + '"]:checked') || {}).value || "";
  const field = name => (form.querySelector('[name="' + name + '"]').value || "").trim();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");

  // ----- Policy: book at least 24 hours ahead → earliest date is tomorrow -----
  if (dateInput) {
    const t = new Date(); t.setDate(t.getDate() + 1);
    dateInput.min = t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate());
  }

  // ----- Inspo uploads: preview + limits -----
  const mb = bytes => (bytes / 1048576).toFixed(1) + " MB";
  let previewUrls = [];

  function checkFiles() {
    const files = [...(fileInput ? fileInput.files : [])];
    const total = files.reduce((s, f) => s + f.size, 0);
    if (files.length > MAX_FILES) return "Please attach up to " + MAX_FILES + " files.";
    if (total > MAX_TOTAL_MB * 1048576) return "Your files add up to " + mb(total) + ". Please keep them under " + MAX_TOTAL_MB + " MB total.";
    return "";
  }

  function renderFiles() {
    previewUrls.forEach(u => URL.revokeObjectURL(u));
    previewUrls = [];
    const files = [...fileInput.files];
    fileList.innerHTML = files.map(f => {
      let thumb = '<span class="file-ico" aria-hidden="true">' + esc((f.name.split(".").pop() || "file").slice(0, 4).toUpperCase()) + "</span>";
      if (/^image\/(png|jpe?g|gif|webp)$/i.test(f.type)) {
        const u = URL.createObjectURL(f); previewUrls.push(u);
        thumb = '<img src="' + u + '" alt="">';
      }
      return "<li>" + thumb + "<span>" + esc(f.name) + "<small>" + mb(f.size) + "</small></span></li>";
    }).join("");
    const problem = checkFiles();
    if (problem) showToast(problem, true); else if (toast.classList.contains("err")) toast.className = "toast";
  }
  if (fileInput && fileList) fileInput.addEventListener("change", renderFiles);

  // ----- Calendar helpers -----
  // "2026-12-10" + "13:00" → {date:"20261210", start:"20261210T130000", end:"20261210T150000"}
  function eventTimes(date, timeOfDay) {
    const [y, m, d] = date.split("-").map(Number);
    const [hh, mm] = (TIME_OF_DAY_START[timeOfDay] || "10:00").split(":").map(Number);
    const fmt = dt => dt.getFullYear() + pad(dt.getMonth() + 1) + pad(dt.getDate()) + "T" + pad(dt.getHours()) + pad(dt.getMinutes()) + "00";
    const start = new Date(y, m - 1, d, hh, mm);
    const end = new Date(start.getTime() + APPOINTMENT_HOURS * 3600000);
    return { start: fmt(start), end: fmt(end) };
  }

  // iCalendar text escaping + 75-octet line folding (RFC 5545)
  const icsText = s => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  function fold(line) {
    const out = []; let cur = ""; let bytes = 0;
    for (const ch of line) {
      const b = new TextEncoder().encode(ch).length;
      if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; bytes = 0; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join("\r\n ");
  }

  function buildIcs({ title, description, times, clientName, clientEmail }) {
    const now = new Date();
    const stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + "T" +
      pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + "Z";
    const uid = stamp + "-" + Math.random().toString(36).slice(2, 10) + "@gelxreem";
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//" + BUSINESS_NAME + "//Booking Request//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      // US Eastern time zone definition so the time shows correctly in any calendar app
      "BEGIN:VTIMEZONE", "TZID:" + TIMEZONE,
      "BEGIN:DAYLIGHT", "TZOFFSETFROM:-0500", "TZOFFSETTO:-0400", "TZNAME:EDT",
      "DTSTART:19700308T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", "END:DAYLIGHT",
      "BEGIN:STANDARD", "TZOFFSETFROM:-0400", "TZOFFSETTO:-0500", "TZNAME:EST",
      "DTSTART:19701101T020000", "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", "END:STANDARD",
      "END:VTIMEZONE",
      "BEGIN:VEVENT",
      "UID:" + uid,
      "DTSTAMP:" + stamp,
      "DTSTART;TZID=" + TIMEZONE + ":" + times.start,
      "DTEND;TZID=" + TIMEZONE + ":" + times.end,
      "SUMMARY:" + icsText(title),
      "DESCRIPTION:" + icsText(description),
      "LOCATION:" + icsText(LOCATION),
      "STATUS:TENTATIVE",
      "ORGANIZER;CN=" + icsText(BUSINESS_NAME) + ":mailto:" + BOOKING_EMAIL,
      "ATTENDEE;CN=" + icsText(clientName) + ";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION:mailto:" + clientEmail,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(title), "TRIGGER:-PT24H", "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(title), "TRIGGER:-PT1H", "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ];
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  function googleLink(title, details, times) {
    const p = new URLSearchParams({
      action: "TEMPLATE", text: title, details: details, location: LOCATION,
      dates: times.start + "/" + times.end, ctz: TIMEZONE
    });
    return "https://calendar.google.com/calendar/render?" + p.toString();
  }

  function outlookLink(title, details, date, timeOfDay) {
    const [hh, mm] = (TIME_OF_DAY_START[timeOfDay] || "10:00").split(":").map(Number);
    const [y, m, d] = date.split("-").map(Number);
    const start = new Date(y, m - 1, d, hh, mm);
    const end = new Date(start.getTime() + APPOINTMENT_HOURS * 3600000);
    const local = dt => dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate()) + "T" + pad(dt.getHours()) + ":" + pad(dt.getMinutes()) + ":00";
    const p = new URLSearchParams({
      path: "/calendar/action/compose", rru: "addevent", subject: title, body: details,
      location: LOCATION, startdt: local(start), enddt: local(end)
    });
    return "https://outlook.live.com/calendar/0/deeplink/compose?" + p.toString();
  }

  // Posts a FormData (text fields + files) to FormSubmit through a hidden form
  // and frame. Resolves when FormSubmit's reply page loads in the frame.
  const FRAME_NAME = "gelxreem-booking-frame";
  function postToFormSubmit(data) {
    return new Promise((resolve, reject) => {
      let frame = document.querySelector('iframe[name="' + FRAME_NAME + '"]');
      if (!frame) {
        frame = document.createElement("iframe");
        frame.name = FRAME_NAME;
        frame.title = "Booking email";
        frame.setAttribute("aria-hidden", "true");
        frame.style.display = "none";
        document.body.appendChild(frame);
      }
      const post = document.createElement("form");
      post.method = "POST";
      post.action = "https://formsubmit.co/" + encodeURIComponent(BOOKING_EMAIL);
      post.enctype = "multipart/form-data";
      post.target = FRAME_NAME;
      post.style.display = "none";
      for (const [key, value] of data.entries()) {
        const input = document.createElement("input");
        input.name = key;
        if (value instanceof File) {
          input.type = "file";
          const dt = new DataTransfer();
          dt.items.add(value);
          input.files = dt.files;
        } else {
          input.type = "hidden";
          input.value = value;
        }
        post.appendChild(input);
      }
      const timer = setTimeout(() => { cleanup(); reject(new Error("timed out")); }, 60000);
      function cleanup() { clearTimeout(timer); frame.onload = null; post.remove(); }
      frame.onload = () => { cleanup(); resolve(); };
      document.body.appendChild(post);
      post.submit();
    });
  }

  // File → {name, type, data(base64)} for the Apps Script backend
  function toBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve({ name: file.name, type: file.type || "application/octet-stream", data: String(r.result).split(",")[1] || "" });
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });
  }

  function showToast(html, isErr) {
    toast.className = "toast show" + (isErr ? " err" : "");
    toast.innerHTML = html;
  }

  // ----- Submit -----
  form.addEventListener("submit", async e => {
    e.preventDefault();

    const name = field("name");
    const email = field("email");
    const date = field("date");
    const time = field("time");
    const missing = [];
    if (!name) missing.push("your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) missing.push("a valid email");
    if (!checked("length")) missing.push("a length");
    if (!checked("shape")) missing.push("a shape");
    if (!date) missing.push("a date");
    if (!time) missing.push("a time of day");
    if (missing.length) {
      showToast("Please add " + missing.join(", ").replace(/, ([^,]*)$/, " and $1") + " so Reem can plan your set.", true);
      return;
    }
    if (dateInput && dateInput.min && date < dateInput.min) {
      showToast("Appointments need at least 24 hours' notice. Please pick a later date.", true);
      return;
    }
    const fileProblem = checkFiles();
    if (fileProblem) { showToast(fileProblem, true); return; }
    if (!form.querySelector('[name="policies"]').checked) {
      showToast("Please confirm you've read the policies and understand the $5 deposit.", true);
      return;
    }

    const addons = [...form.querySelectorAll('[name="addon"]:checked')].map(a => a.value);
    const estimate = document.getElementById("estimate");
    const files = [...(fileInput ? fileInput.files : [])];
    const prettyDate = new Date(date + "T12:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

    const info = {
      "Name": name,
      "Email": email,
      "Phone": field("phone") || "Not given",
      "Instagram": field("instagram") ? "@" + field("instagram").replace(/^@/, "") : "Not given",
      "Length": checked("length"),
      "Shape": checked("shape"),
      "Add-ons": addons.length ? addons.join(", ") : "None",
      "Date": prettyDate,
      "Time of day": time + " (starts " + TIME_OF_DAY_START[time] + ")",
      "Design details": field("details") || "None given",
      "Inspo files": files.length ? files.map(f => f.name).join(", ") : "None",
      "Estimate from site": estimate ? estimate.textContent : "",
      "Policies & $5 deposit": "Client confirmed"
    };

    const title = BUSINESS_NAME + " nails: " + name + " (" + info.Length + " " + info.Shape + ")";
    const details = "Booking REQUEST — not confirmed until Reem replies and the $5 deposit is in.\n\n" +
      Object.entries(info).map(([k, v]) => k + ": " + v).join("\n") +
      (files.length ? "\n\nInspo files are attached to the booking email." : "");
    const times = eventTimes(date, time);
    const ics = buildIcs({ title, description: details, times, clientName: name, clientEmail: email });
    const icsName = "GelXReem-" + date + "-" + name.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") + ".ics";
    const icsFile = new File([ics], icsName, { type: "text/calendar" });
    const gLink = googleLink(title, details, times);
    const oLink = outlookLink(title, details, date, time);

    // Email to Reem (client is CC'd) with the invite + inspo files attached
    const data = new FormData();
    data.append("_subject", "New booking request: " + name + " · " + prettyDate + " (" + time + ")");
    data.append("_template", "table");
    data.append("_captcha", "false");
    data.append("_replyto", email);
    data.append("_cc", email);
    Object.entries(info).forEach(([k, v]) => data.append(k, v));
    data.append("Add to Google Calendar", gLink);
    data.append("Add to Outlook calendar", oLink);
    data.append("Submitted", new Date().toLocaleString());
    data.append("attachment", icsFile, icsName);
    files.forEach((f, i) => data.append("attachment" + (i + 1), f, f.name));

    submitBtn.disabled = true;
    const btnText = submitBtn.textContent;
    submitBtn.textContent = files.length ? "Sending your request and pics…" : "Sending your request…";
    showToast("Sending…");

    // FormSubmit only accepts file attachments from a normal form post (not
    // fetch/AJAX), so the request is posted from a hidden form into a hidden
    // frame. The client's page never changes.
    let sent = false;
    try {
      if (BOOKING_ENDPOINT) {
        const payload = {
          name, email, length: info.Length, shape: info.Shape, date, time,
          start: TIME_OF_DAY_START[time], hours: APPOINTMENT_HOURS, prettyDate,
          title, description: details, info,
          website: field("website"),
          files: await Promise.all(files.map(toBase64))
        };
        // Sent as text/plain so the browser doesn't need a CORS preflight,
        // which Apps Script web apps don't answer.
        const res = await fetch(BOOKING_ENDPOINT, { method: "POST", body: JSON.stringify(payload) });
        const body = await res.json().catch(() => ({}));
        sent = res.ok && body.ok === true;
        if (!sent) console.error("Booking backend:", body);
      } else {
        await postToFormSubmit(data);
        sent = true;
      }
    } catch (err) {
      console.error("Booking request failed:", err);
    }
    submitBtn.disabled = false;
    submitBtn.textContent = btnText;

    const icsUrl = URL.createObjectURL(icsFile);
    const calButtons =
      '<div class="cal-actions">' +
        '<a class="btn small" href="' + esc(gLink) + '" target="_blank" rel="noopener">Add to Google Calendar</a>' +
        '<a class="btn small ghost" href="' + icsUrl + '" download="' + esc(icsName) + '">Download invite (Apple / Outlook)</a>' +
      "</div>";

    if (sent) {
      showToast(
        "<strong>Request sent!</strong> Reem got your details" + (files.length ? " and " + files.length + " inspo file" + (files.length > 1 ? "s" : "") : "") +
        (BOOKING_ENDPOINT
          ? ", and it's on her calendar. A calendar invite is on its way to "
          : ", and a copy with the calendar invite is on its way to ") +
        esc(email) + ". It's tentative until Reem confirms and your $5 deposit is in." +
        calButtons
      );
      form.reset();
      if (fileList) fileList.innerHTML = "";
      form.dispatchEvent(new Event("change"));
    } else {
      showToast(
        "<strong>We couldn't send your request.</strong> Please try again in a minute, or email it to " +
        '<a href="mailto:' + BOOKING_EMAIL + "?subject=" + encodeURIComponent("Booking request: " + name) + "&body=" + encodeURIComponent(details) + '">' + BOOKING_EMAIL + "</a> " +
        "with your inspo pics attached. You can still save the date:" + calButtons, true
      );
    }
  });
})();
