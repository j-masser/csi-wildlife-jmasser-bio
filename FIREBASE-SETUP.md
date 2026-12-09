# Turning on student sign-in, progress tracking and the teacher dashboard

This takes about 15 minutes and is free. Firebase's free "Spark" plan is far more than one school needs.
Until you finish step 3, the site works exactly as it does now, with no sign-in and no tracking.

The dashboard will be at **https://j-masser.github.io/csi-wildlife-jmasser-bio/teacher.html**

---

## 0. Check with your tech department first (recommended)

- **Student data:** names, school emails, pages visited and quiz answers are stored in *your* Firebase (Google Cloud) project.
  Some districts must approve any app that stores student data. Ask before you use it with students.
- **Google sign-in for students:** Google Workspace for Education often blocks students under 18 from signing into apps that IT hasn't approved.
  If students see "Access blocked" or "This app is blocked", ask IT to mark the app as **Trusted**:
  Admin console → Security → Access and data control → API controls → Manage Third-Party App Access.
  You can also switch students to email + password sign-in (step 3, `signInMethods`).
- **Web filter:** students' computers must be able to reach `*.firebaseapp.com`, `*.googleapis.com` and `apis.google.com`.

## 1. Create the Firebase project

1. Go to <https://console.firebase.google.com> and sign in with your Google account.
2. Click **Create a project** (or Add project). Name it something like `csi-wildlife`.
3. Google Analytics: turn it **off**, since it isn't needed. Then click **Create project**.

## 2. Add a web app

1. On the project's home page, click the **</>** (Web) icon.
2. Nickname: `csi-wildlife`. Leave "Firebase Hosting" **unchecked**. Click **Register app**.
3. Firebase shows a block of code containing `firebaseConfig = { apiKey: "...", authDomain: "...", ... }`.
   Keep this page open for step 3.

## 3. Fill in `js/csi-config.js`

Open `js/csi-config.js` and copy four values from that block into it:

```js
firebase: {
  apiKey: "AIza....",
  authDomain: "csi-wildlife-xxxxx.firebaseapp.com",
  projectId: "csi-wildlife-xxxxx",
  appId: "1:1234567890:web:abc123..."
},
```

Then adjust the other settings if you want to:

| Setting | What it does |
|---|---|
| `signInMethods` | `["google"]` = "Sign in with Google" button. `["google","password"]` = also offer email + password. `["password"]` = email + password only. |
| `allowedEmailDomains` | e.g. `["yourschool.org"]` lets in only school accounts. Leave `[]` to allow any account. |
| `classPeriods` | The class list students pick from the first time they sign in. Rename the entries to match your sections. |
| `requireLogin` | `true` = students must sign in before using the site. |
| `rapidSeconds` | Answers given closer together than this many seconds count as "rapid clicking" on the dashboard. |

(The apiKey isn't a secret. It's meant to be public, and the security rules in step 6 protect the data.)

Upload the changed `js/csi-config.js` to GitHub, replacing the old one.

## 4. Turn on sign-in

1. In the left menu: **Build → Authentication → Get started**.
2. **Sign-in method** tab → **Google** → Enable → pick your support email → **Save**.
3. If you listed `"password"` in step 3: also enable **Email/Password**.
4. **Settings** tab → **Authorized domains** → **Add domain** → `j-masser.github.io` → Add.

## 5. Create the database

1. Left menu: **Build → Firestore Database → Create database**.
2. Location: pick a US location (e.g. `nam5` or `us-east1`). This can't be changed later.
3. Choose **Start in production mode** → **Create**.

## 6. Paste in the security rules

1. In Firestore, open the **Rules** tab.
2. Delete everything there, paste in the whole contents of the `firestore.rules` file from the site folder, and click **Publish**.

These rules mean:
- A student can only read and change their own progress.
- Only teachers you list (step 7) can see everyone's data.
- No one can make themselves a teacher.

*Optional:* to accept only school accounts at the database level too, edit the `schoolAccount()` function in the rules:
```
function schoolAccount() {
  return request.auth.token.email.matches('.*@yourschool[.]org');
}
```

## 7. Make yourself a teacher

1. In Firestore, open the **Data** tab → **+ Start collection**.
2. Collection ID: `teachers` → Next.
3. Document ID: your school email address in **all lowercase**, e.g. `jsmith@school.org`.
4. Add one field, for example `name` (string) = your name → **Save**.

Repeat step 7 for any co-teacher who should see the dashboard: add another document to `teachers` named with their email.

## 8. Try it

1. Open the site in a private/incognito window and sign in as a student (or use a test account). Pick a class, answer a quiz or two.
2. Open **teacher.html** in your normal window and sign in with your teacher account. The student should appear, and the dashboard updates live as they work.

---

## How the dashboard decides a student is "Likely guessing"

Every click on "Am I right?" is saved with the answer chosen and the time since the previous click.

| Label | Meaning |
|---|---|
| **First try** | Correct on the first submission. |
| **Retried** | Wrong at first, then fixed it, with time between tries to think. |
| **Likely guessing** | 2 or more wrong answers **and** either most of the tries came less than `rapidSeconds` apart, or they worked through almost every possible choice. |
| **Not solved yet** | Answered, but never got it right. |

Click a student's row to see every answer in order (✗ #7 · 2s · ✗ #8 · 2s · ✓ #10), the time between clicks, and the pages they visited with time spent on each.
The **Quiz overview** at the bottom shows, for each question, the % correct on first try and the most common wrong first answer, which is useful for deciding what to reteach.
**Download spreadsheet (CSV)** gives you everything in Excel/Sheets.

## Good to know

- "Continue where you left off": when a student signs in on any computer, the home page offers to take them back to the last page they were on. Cases they've already solved stay unlocked.
- Opening the site from a downloaded folder (not the GitHub web address) works without sign-in and doesn't track anything.
- A tech-savvy student could edit their *own* records using browser developer tools. They can't see or change anyone else's. Treat the dashboard as a teaching aid, not a secure exam.
- To remove a student's data (e.g. at the end of the year), click their row → **Delete this student's data**. You can also delete their account under Authentication → Users.
- **Teacher view of the student site:** click **View student site** on the dashboard (or the **Teacher Dashboard** link in any page's footer). When you're signed in as a teacher, nothing you do is recorded, you aren't asked for a class, and both "Case Solved" sections are unlocked so you can jump anywhere.
- **Finishing:** the last page (Ivory Trade) has an **I'm done** button. It opens a celebration page and marks the student as finished. The dashboard's **Finished** column shows the date.
