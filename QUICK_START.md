# Quick Start: Reset Functions Setup

## TL;DR - 3 Steps to Get Started

### 1. Generate a Secret

Run in terminal:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the output (e.g., `a8f3c9e2b7d4f1e6c8a9b2d7e5f3c1a4`)

### 2. Configure Firebase

```bash
firebase functions:config:set admin.secret="YOUR_SECRET_FROM_STEP_1"
```

### 3. Update admin.js

Find and replace all 3 occurrences of `YOUR_STRONG_SECRET` in `admin.js` with your actual secret from Step 1.

**Lines to update:** 419, 464, 520

### 4. Deploy

```bash
firebase deploy --only functions
```

## Done! 🎉

Now your admin panel reset buttons will work:

- ✅ Reset All Votes
- ✅ Reset Voter Statuses (Server)
- ✅ Reset All (Server-side)

---

**For detailed information, see:** [FIREBASE_FUNCTION_SETUP.md](./FIREBASE_FUNCTION_SETUP.md)
