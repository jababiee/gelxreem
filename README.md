# GelXReem Website

A website developed for GelXReem, a small nail art business located in Blacksburg, Virginia. This project was created as part of the BIT 4484 Project Management Capstone course at Virginia Tech.

## Project Overview

The purpose of this website is to help streamline appointment requests and improve client organization for GelXReem as the business continues to grow. The site provides:

- Service information and pricing
- Appointment request functionality
- Portfolio/gallery of nail designs
- Business availability information
- Online booking with calendar invites and inspo-pic uploads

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

The booking form (`booking.js`) collects the client's details, nail choices, preferred date/time, and inspo files (PNG, JPG, HEIC, PDF, etc.). On submit it:

1. Builds a calendar invite (`.ics`) with everything from the form (tentative until Reem confirms, with reminders 24 hours and 1 hour before).
2. Emails Reem the request through [FormSubmit](https://formsubmit.co) with the `.ics` invite and the inspo files attached, plus "Add to Google Calendar" and "Add to Outlook" links. The client is CC'd, so they get the same email and invite.
3. Shows the client "Add to Google Calendar" and "Download invite" buttons.

**One-time setup:** the first time the form is submitted, FormSubmit sends `gelxreem@gmail.com` an "Activate Form" email. Click the link once and every request after that is delivered.

Settings Reem can change (email, appointment length, start time for Morning/Afternoon/Evening, upload limits) are at the top of `booking.js`.

## Capstone Project

This project was completed for BIT 4484 Project Management at Virginia Tech. The objective was to provide a practical business solution that improves scheduling efficiency, client management, and business growth support for GelXReem.
