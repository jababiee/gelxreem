/**
 * GelXReem booking backend (Google Apps Script)
 * ---------------------------------------------
 * Runs free on Reem's Google account (gelxreem@gmail.com). When a client
 * submits the booking form on the website, this:
 *   1. saves their inspo files to Google Drive ("GelXReem Inspo" folder),
 *   2. puts the booking on Reem's Google Calendar (yellow = pending request),
 *      with every form answer + links to the inspo files in the event,
 *      and sends the client a Google Calendar invite,
 *   3. emails Reem the request with the inspo files attached.
 *
 * Setup steps are in README.md under "Booking backend setup".
 */

// ===== Settings Reem can change =====
const NOTIFY_EMAIL = "gelxreem@gmail.com";     // who gets the booking email
const INSPO_FOLDER_NAME = "GelXReem Inspo";    // Drive folder for inspo files
const LOCATION = "Blacksburg, VA";
const INVITE_CLIENT = true;                    // send the client a Google Calendar invite
const PENDING_COLOR = CalendarApp.EventColor.YELLOW;

/** Visiting the web app URL in a browser shows this, so you can tell it's live. */
function doGet() {
  return ContentService.createTextOutput("GelXReem booking backend is running.");
}

/** Called by the website's booking form. */
function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);

    // Spam trap: real people never fill the hidden "website" field.
    if (b.website) return reply({ ok: true });

    const required = ["name", "email", "length", "shape", "date", "start"];
    const missing = required.filter(k => !b[k]);
    if (missing.length) return reply({ ok: false, error: "Missing: " + missing.join(", ") });

    // ----- 1. Save inspo files to Drive -----
    const files = (b.files || []).slice(0, 10);
    const blobs = files.map(f =>
      Utilities.newBlob(Utilities.base64Decode(f.data), f.type || "application/octet-stream", f.name || "inspo"));
    let fileLinks = [];
    if (blobs.length) {
      const parent = getOrCreateFolder(INSPO_FOLDER_NAME, DriveApp.getRootFolder());
      const folder = parent.createFolder(b.date + " " + b.name);
      fileLinks = blobs.map(blob => {
        const file = folder.createFile(blob);
        return file.getName() + ": " + file.getUrl();
      });
    }

    // ----- 2. Put it on Reem's calendar -----
    const [y, m, d] = b.date.split("-").map(Number);
    const [hh, mm] = b.start.split(":").map(Number);
    const start = new Date(y, m - 1, d, hh, mm);   // script time zone = America/New_York
    const end = new Date(start.getTime() + (Number(b.hours) || 2) * 3600000);

    const description = (b.description || "") +
      (fileLinks.length ? "\n\nInspo files (Google Drive):\n" + fileLinks.join("\n") : "");
    const title = "REQUEST: " + (b.title || ("Nails: " + b.name));

    const options = { description: description, location: LOCATION };
    if (INVITE_CLIENT && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) {
      options.guests = b.email;
      options.sendInvites = true;
    }
    const event = CalendarApp.getDefaultCalendar().createEvent(title, start, end, options);
    event.setColor(PENDING_COLOR);
    event.addPopupReminder(24 * 60);
    event.addPopupReminder(60);
    const eventLink = "https://www.google.com/calendar/event?eid=" +
      Utilities.base64Encode(event.getId().split("@")[0] + " " + CalendarApp.getDefaultCalendar().getId()).replace(/=+$/, "");

    // ----- 3. Email Reem with the files attached -----
    const rows = Object.entries(b.info || {}).map(([k, v]) =>
      "<tr><td style='padding:4px 12px 4px 0;color:#7a5a4f'><b>" + esc(k) + "</b></td><td style='padding:4px 0'>" +
      esc(v).replace(/\n/g, "<br>") + "</td></tr>").join("");
    const html =
      "<p>New booking request from <b>" + esc(b.name) + "</b>. It's on your Google Calendar in yellow (pending).</p>" +
      "<p><a href='" + eventLink + "'>Open it in Google Calendar</a></p>" +
      "<table style='border-collapse:collapse;font-family:sans-serif;font-size:14px'>" + rows + "</table>" +
      (fileLinks.length ? "<p>Inspo files are attached and saved in Drive → " + esc(INSPO_FOLDER_NAME) + ".</p>" : "") +
      "<p style='color:#7a5a4f'>Reply to this email to reach the client. When you confirm, change the event color " +
      "and remove \"REQUEST:\" from the title.</p>";

    MailApp.sendEmail({
      to: NOTIFY_EMAIL,
      replyTo: b.email,
      subject: "New booking request: " + b.name + " · " + (b.prettyDate || b.date) + " (" + (b.time || b.start) + ")",
      htmlBody: html,
      attachments: blobs
    });

    return reply({ ok: true, eventLink: eventLink });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: String(err) });
  }
}

/** Run this once from the editor to grant permissions and send yourself a test booking. */
function testBooking() {
  const d = new Date(); d.setDate(d.getDate() + 3);
  const date = Utilities.formatDate(d, "America/New_York", "yyyy-MM-dd");
  const res = doPost({ postData: { contents: JSON.stringify({
    name: "TEST client", email: NOTIFY_EMAIL, length: "Medium", shape: "Almond",
    date: date, start: "13:00", hours: 2, time: "Afternoon",
    title: "GelXReem nails: TEST client (Medium Almond)",
    description: "TEST booking from the Apps Script editor. Safe to delete.",
    info: { "Name": "TEST client", "Length": "Medium", "Shape": "Almond", "Date": date, "Time of day": "Afternoon" },
    files: [{ name: "test.txt", type: "text/plain", data: Utilities.base64Encode("test inspo file") }]
  }) } });
  console.log(res.getContent());
}

function getOrCreateFolder(name, parent) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
