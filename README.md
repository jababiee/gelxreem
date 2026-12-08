# GelXReem Website

A website developed for GelXReem, a small nail art business located in Blacksburg, Virginia. This project was created as part of the BIT 4484 Project Management Capstone course at Virginia Tech.

## Project Overview

The purpose of this website is to help streamline appointment requests and improve client organization for GelXReem as the business continues to grow. The site provides:

- Service information and pricing
- Appointment request functionality
- Portfolio/gallery of nail designs
- Business availability information
- Online booking that adds requests to Reem's Google Calendar, with inspo-pic uploads

## Technology Stack

- HTML
- CSS
- JavaScript
- GitHub Pages

## Deployment

The website is deployed using GitHub Pages.

1. Upload all project files to the repository.
2. Navigate to **Settings → Pages**.
3. Under **Build and Deployment**, select:
   - Source: Deploy from a branch
   - Branch: `main`
   - Folder: `/ (root)`
4. Save changes and allow several minutes for deployment.

## Booking Process

The booking form (`booking.js`) collects the client's details, nail choices, preferred date/time, and inspo files (PNG, JPG, HEIC, PDF, etc.). On submit it sends everything to the booking backend, a small Google Apps Script (`apps-script/Code.gs`) that runs free on Reem's Google account. The backend:

1. Puts the booking on Reem's Google Calendar in yellow (pending), titled "REQUEST: …", with every form answer, links to the inspo files, and reminders 24 hours and 1 hour before.
2. Sends the client a Google Calendar invite for that time.
3. Saves the inspo files to Reem's Google Drive in a "GelXReem Inspo" folder.
4. Emails `gelxreem@gmail.com` the request with the inspo files attached. Replying to that email goes to the client.

The client also sees "Add to Google Calendar" and "Download invite" buttons after submitting. If the backend URL isn't set yet, the form falls back to emailing through [FormSubmit](https://formsubmit.co).

Each booking email has **Confirm booking** and **Decline** buttons. Confirm turns the event green, removes "REQUEST:" from the title, and emails the client a confirmation. Decline removes the event and emails the client that the time doesn't work. Both open a page on the website (`booking-action.html`) that asks "Are you sure?" first. That page talks to the backend in the background, so it works even when the browser is signed in to several Google accounts (opening the Apps Script link directly fails with "Sorry, unable to open the file at this time" in that case). (Google Calendar never shows Reem a Yes/No RSVP on these events because she is the organizer, so the buttons are how she accepts.)

Settings Reem can change (appointment length, start time for Morning/Afternoon/Evening, upload limits) are at the top of `booking.js`; backend settings (notify email, Drive folder, whether to invite the client) are at the top of `apps-script/Code.gs`.

### Booking backend setup (one time, about 5 minutes)

Do this signed in to **gelxreem@gmail.com**, since bookings go to the calendar, Drive, and Gmail of whoever sets it up.

1. Go to [script.google.com](https://script.google.com) → **New project**. Name it "GelXReem Booking".
2. Delete everything in `Code.gs`, then paste in the contents of [`apps-script/Code.gs`](apps-script/Code.gs). Save.
3. Click the gear (**Project Settings**) → set **Time zone** to `(GMT-05:00) Eastern Time - New York`.
4. Back in the editor, pick **testBooking** in the function dropdown and click **Run**. Google asks for permission: **Review permissions** → choose gelxreem@gmail.com → **Advanced** → **Go to GelXReem Booking (unsafe)** → **Allow**. (The "unsafe" warning appears because the script is your own and hasn't been reviewed by Google.) Check that a yellow "REQUEST: …TEST client…" event appeared on the calendar 3 days from now and a test email arrived. Delete the test event.
5. Click **Deploy** → **New deployment** → gear icon → **Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
6. In this repo, open `booking.js` and paste the URL between the quotes on the `const BOOKING_ENDPOINT = "";` line. Commit. The site updates in a few minutes.

If you change `Code.gs` later, paste the new code into the Apps Script project, save, then use **Deploy → Manage deployments → pencil (Edit) → Version: New version → Deploy** so the URL stays the same. Bookings made before an update won't have working Confirm/Decline buttons if the buttons were added after them.

## Capstone Project

This project was completed for BIT 4484 Project Management at Virginia Tech. The objective was to provide a practical business solution that improves scheduling efficiency, client management, and business growth support for GelXReem.
