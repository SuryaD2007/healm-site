# Draft: privacy wording for the website waitlist

Status: section 2 (2.1 to 2.7) was applied to `src/content/legal/privacy.html` on December 23, 2026 (task
t-1223-1911-fc6f), dated that day, without the conditional log change in 2.5 or the Apple wording in question 10.
The owner approves the wording before any push. Section 3 (the app repo) and the questions in section 4 are still
open.

## 1. The problem

The website's waitlist form collects an email address (`POST {email, source: "web", website}`), but the privacy
policy says Healm's server holds "your email only if you join the clinician waitlist". The policy also describes
only the app, so it doesn't say why a website email is kept or how to have it removed.

The form sends nothing yet: `waitlistUrl` in `src/lib/site.ts` is still a placeholder, and the form asks people to
email gethealm@gmail.com instead. Publish the new wording before, or together with, the real URL.

## 2. Changes to `src/content/legal/privacy.html`

Line numbers are as of this draft. The contact address is the one in `src/lib/site.ts`. In the page it stays a
`mailto:` link, as it is now.

### 2.1 Date (line 2)

| Now | Proposed |
| --- | --- |
| Last updated November 20, 2026 | Last updated [the day you publish this] |

### 2.2 Opening paragraph (line 4)

Only the second sentence changes.

| Now | Proposed |
| --- | --- |
| Healm's server holds an account with no name, your daily counts, and your email only if you join the clinician waitlist. | Healm's server holds an account with no name, your daily counts, and your email only if you join a waitlist, in the app or on Healm's website. |

### 2.3 "On Healm's server" table: one new row (after line 34)

The clinician waitlist row stays as it is:

> | Your email and, if you add it, your phone number | Only if you join the clinician waitlist, so Healm can tell you when clinicians arrive. Removed when you leave the list or delete everything. |

Add this row under it:

| What | Why, and for how long |
| --- | --- |
| Your email, if you join the waitlist on Healm's website | So Healm can email you when it is on the App Store or when the public beta opens. The website takes your email only, notes that it came from the website, and asks for no health information. It is never sold or used for ads. Kept until you ask to be removed: email gethealm@gmail.com. Delete everything in the app does not remove it. |

What this row rests on:

| Statement | Where it comes from |
| --- | --- |
| The form asks for an email and no health information | This repo: `src/components/WaitlistForm.astro` |
| The request carries the email, `source: "web"` and a hidden spam-trap field that people leave empty | This repo: `src/scripts/waitlist.ts` |
| The server stores only the email and the source (no date, IP address or spam-trap value) | owner to confirm |
| It is kept on Healm's server, in the same Supabase project as the app's waitlist | owner to confirm |
| Emails are sent for the App Store launch and the public beta | owner to confirm (the form only mentions the App Store, see question 3) |
| Kept until you ask to be removed | owner to confirm |
| Delete everything in the app does not remove it, even for the same address | owner to confirm |
| Never sold or used for ads | The "No tracking" section already says Healm does not sell or rent anything about you; for this list, owner to confirm |

### 2.4 "Export and delete" (line 125)

| Now | Proposed |
| --- | --- |
| **Delete everything** removes your account from Healm's server first: the account, your daily counts, your waitlist entry, and any Apple ID link. | **Delete everything** removes your account from Healm's server first: the account, your daily counts, your clinician waitlist entry, and any Apple ID link. |

Add at the end of the same paragraph:

> Delete everything covers the app only. If you left your email on Healm's website, email gethealm@gmail.com to have it removed.

### 2.5 "Who helps run Healm", Supabase row (line 131)

| Now | Proposed |
| --- | --- |
| Hosts Healm's server, database, and sign-in, in the United States. | Hosts Healm's server, database, sign-in, and the website's waitlist, in the United States. |

That the website's list is there, and in the United States, is owner to confirm.

The same row goes on to say "Healm's own logs record one line per call: the function, a scrambled account id, the
result, and how long it took. Never what was sent." A website signup has no account. If `web-waitlist` logs the
same way without an id, and never logs the email, change "a scrambled account id" to "a scrambled account id if
there is one". What it logs is owner to confirm.

### 2.6 "Your choices and rights" (line 150)

| Now | Proposed |
| --- | --- |
| For anything you cannot do in the app, email gethealm@gmail.com. | For anything you cannot do in the app, including leaving the website's waitlist, email gethealm@gmail.com. |

### 2.7 Closing note (line 158)

| Now | Proposed |
| --- | --- |
| This policy describes what the Healm app does today. | This policy describes what the Healm app and website do today. |

The rest of the note stays.

### Checked and left alone

- "Healm's server holds only what it needs to run the service. None of it is health information." (line 27): still
  true, if the server stores only what the table above says.
- "No tracking" (line 121): the form adds no tracking, analytics or advertising tool.
- "Changes" (line 153): its promise to tell you in the app is about what leaves your phone.

## 3. The app repo's `docs/site/privacy.html`

That page is the source of the website's words, so it needs the same edits, or the next copy from it would undo
them. This draft was written without seeing it; whether it still matches the site's November 20 version is
owner to confirm.

In words:

1. Move the "Last updated" date to the day of the change.
2. In the opening paragraph, say the email is held only if you join a waitlist, in the app or on the website.
3. In the server table, add a row after the clinician waitlist one for the website's waitlist email: why it is
   kept, that only the email is taken and no health information is asked for, that it is never sold or used for
   ads, how to be removed, and that Delete everything does not remove it.
4. In "Export and delete", call the entry that Delete everything removes the clinician waitlist entry, and add that
   a website email is removed by writing to the contact address.
5. In the Supabase row, add the website's waitlist, and adjust the log sentence if signups are logged without an
   account id.
6. In "Your choices and rights", name leaving the website's waitlist as something to email about.
7. In the closing note, say the policy covers the app and the website.

## 4. Questions for the owner

1. **Backend.** Does `web-waitlist` write to the same Supabase project as the app's waitlist? What does it store
   besides the email and source: a date, an IP address (for rate limits), anything else? What does it log? All
   owner to confirm.
2. **Retention.** Kept until someone asks, or deleted after the launch email? Suggested: delete the list within a
   set time after the launch email, and say that time in the new row.
3. **Public beta.** The form says only "We'll email you when Healm is on the App Store", and the FAQ says the same
   while also saying Healm is in beta now. If you will also email about a public beta, the form and FAQ words
   should say so before anyone signs up (`WaitlistForm.astro`, `DownloadChapter.astro`, `faqs.ts`). If you won't,
   drop "or when the public beta opens" from the new row.
4. **Confirmation email.** Is one sent at signup? If so, say it in the row, and add the sending service to
   "Who helps run Healm".
5. **Sending.** What sends the launch email (Gmail or an email service)? A service that receives the list needs its
   own row in "Who helps run Healm". Will each email carry a way to unsubscribe?
6. **Signups by email.** While the URL is a placeholder, people join by writing to gethealm@gmail.com. Are those
   addresses added to the list? If so, the row should cover them too.
7. **Age.** The policy says Healm is for people 18 and over, and the form doesn't ask. Should the form say "18 and
   over"?
8. **Link by the form.** Should the form link to the privacy policy? Suggested: yes.
9. **Terms.** "The waitlist and Order" in `terms.html` covers only the clinician waitlist. Should it mention the
   website's too?
10. **Noticed on the way, separate from the waitlist.** The opening paragraph says the server holds your email only
    if you join the clinician waitlist, but the table also lists your Apple ID's email if you use Sign in with
    Apple. The proposed sentence in 2.2 has the same gap. To close it, end it with "only if you join a waitlist, in
    the app or on Healm's website, or sign in with Apple."
11. **Lawyer.** The closing note says a lawyer will review the policy before the public launch. Include this change
    in that review?
