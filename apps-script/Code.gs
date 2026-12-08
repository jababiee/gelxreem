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
const ACTION_PAGE = "https://jababiee.github.io/gelxreem/booking-action.html";   // Confirm/Decline page on the website
const PENDING_COLOR = CalendarApp.EventColor.YELLOW;
const CONFIRMED_COLOR = CalendarApp.EventColor.GREEN;

/** Visiting the web app URL in a browser shows this, so you can tell it's live. */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === "confirm" || p.action === "decline") {
    const r = answerBooking(p);
    // The website's confirm page asks for JSON. Fetching in the background sends
    // no Google sign-in, so it works even when several Google accounts are signed in.
    if (p.format === "json") return reply(r);
    return page(r.heading, r.body + (r.ask
      ? "<br><br><a href='" + actionUrl(p.action, String(p.id)) + "' target='_top' style='" + BTN + (p.action === "confirm" ? GREEN : RED) + "'>Open the confirm page</a>"
      : ""));
  }
  return ContentService.createTextOutput("GelXReem booking backend is running.");
}

// ===== Confirm / Decline buttons in Reem's booking email =====
// The buttons open booking-action.html on the website, which shows
// "Confirm this booking?" first (so a link scanner opening the email can't
// confirm or decline anything) and then calls back here with go=1.
// Links are signed, so nobody can guess a working link for someone else's event.
// Returns {ok, heading, body (HTML), ask (true = waiting for "Yes"), action}.

function answerBooking(p) {
  const id = String(p.id || "");
  const action = p.action;
  const out = (heading, body, extra) => Object.assign({ ok: true, heading: heading, body: body, ask: false, action: action }, extra || {});
  if (!id || sign(action + "|" + id) !== p.sig) return out("This link isn't valid.", "", { ok: false });
  const event = CalendarApp.getEventById(id);
  if (!event) return out("This booking is no longer on the calendar.", "It may have been declined or deleted already.", { ok: false });

  const title = event.getTitle();
  const pending = title.indexOf("REQUEST: ") === 0;
  const name = event.getTag("clientName") || "the client";
  const when = Utilities.formatDate(event.getStartTime(), Session.getScriptTimeZone(), "EEEE, MMMM d 'at' h:mm a");

  if (!pending) return out("This booking was already confirmed.", esc(name) + " · " + esc(when));

  // Step 1: ask first
  if (p.go !== "1") {
    const verb = action === "confirm" ? "Confirm" : "Decline";
    return out(verb + " this booking?",
      esc(name) + " · " + esc(when) + "<br><br>" +
      (action === "confirm"
        ? "The event turns green, \"REQUEST:\" is removed from the title, and " + esc(name) + " gets a confirmation email."
        : "The event is removed from your calendar and " + esc(name) + " gets an email saying this time doesn't work."),
      { ask: true });
  }

  // Step 2: do it
  const clientEmail = event.getTag("clientEmail");
  if (action === "confirm") {
    event.setTitle(title.replace(/^REQUEST: /, ""));
    event.setColor(CONFIRMED_COLOR);
    if (clientEmail) MailApp.sendEmail({
      to: clientEmail, replyTo: NOTIFY_EMAIL, name: "GelXReem",
      subject: "Your GelXReem appointment is confirmed · " + when,
      htmlBody: "<p>Hi " + esc(name) + ",</p><p>Reem confirmed your nail appointment on <b>" + esc(when) + "</b> in " + esc(LOCATION) +
        ". It's updated on your calendar.</p><p>Reply to this email with any questions. See you soon!</p><p>Reem · GelXReem</p>"
    });
    return out("Booking confirmed.", esc(name) + " · " + esc(when) + (clientEmail ? "<br>A confirmation email was sent to " + esc(clientEmail) + "." : ""));
  }

  event.deleteEvent();
  if (clientEmail) MailApp.sendEmail({
    to: clientEmail, replyTo: NOTIFY_EMAIL, name: "GelXReem",
    subject: "About your GelXReem request for " + when,
    htmlBody: "<p>Hi " + esc(name) + ",</p><p>Thanks for your request! Unfortunately Reem can't take the appointment on <b>" + esc(when) +
      "</b>. Please reply to this email or book another time on the website.</p><p>Reem · GelXReem</p>"
  });
  return out("Booking declined.", esc(name) + " · " + esc(when) + (clientEmail ? "<br>" + esc(clientEmail) + " was emailed that this time doesn't work." : ""));
}

const BTN = "display:inline-block;padding:10px 20px;border-radius:999px;color:#fff;text-decoration:none;font-family:sans-serif;font-weight:600;";
const GREEN = "background:#2f7a4a;";
const RED = "background:#9b2d2d;";

function actionUrl(action, id) {
  return ACTION_PAGE + "?action=" + action + "&id=" + encodeURIComponent(id) +
    "&sig=" + encodeURIComponent(sign(action + "|" + id));
}

function sign(text) {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty("LINK_SECRET");
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); props.setProperty("LINK_SECRET", secret); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, secret)).replace(/=+$/, "");
}

function page(heading, body) {
  return HtmlService.createHtmlOutput(
    "<div style='font-family:sans-serif;max-width:480px;margin:48px auto;padding:0 16px;color:#3e2420'>" +
    "<h2 style='font-weight:600'>" + heading + "</h2><p style='line-height:1.5'>" + body + "</p></div>"
  ).setTitle("GelXReem booking");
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
    event.setTag("clientEmail", b.email);
    event.setTag("clientName", b.name);
    const confirmUrl = actionUrl("confirm", event.getId());
    const declineUrl = actionUrl("decline", event.getId());
    const eventLink = "https://www.google.com/calendar/event?eid=" +
      Utilities.base64Encode(event.getId().split("@")[0] + " " + CalendarApp.getDefaultCalendar().getId()).replace(/=+$/, "");

    // ----- 3. Email Reem with the files attached -----
    const rows = Object.entries(b.info || {}).map(([k, v]) =>
      "<tr><td style='padding:4px 12px 4px 0;color:#7a5a4f'><b>" + esc(k) + "</b></td><td style='padding:4px 0'>" +
      esc(v).replace(/\n/g, "<br>") + "</td></tr>").join("");
    const html =
      "<p>New booking request from <b>" + esc(b.name) + "</b>. It's on your Google Calendar in yellow (pending).</p>" +
      "<p><a href='" + confirmUrl + "' style='" + BTN + GREEN + "'>Confirm booking</a> &nbsp; " +
      "<a href='" + declineUrl + "' style='" + BTN + RED + "'>Decline</a></p>" +
      "<p><a href='" + eventLink + "'>Open it in Google Calendar</a></p>" +
      "<table style='border-collapse:collapse;font-family:sans-serif;font-size:14px'>" + rows + "</table>" +
      (fileLinks.length ? "<p>Inspo files are attached and saved in Drive → " + esc(INSPO_FOLDER_NAME) + ".</p>" : "") +
      "<p style='color:#7a5a4f'>Reply to this email to reach the client. Confirm turns the event green and emails the client; " +
      "Decline removes the event and lets the client know.</p>";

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
