# Firebase Cloud Function Setup Guide

## Overview

The reset functionality has been converted to a Firebase Cloud Function that can be triggered from the admin panel. This provides secure, server-side reset operations without exposing service account credentials.

## What's Been Implemented

### 1. Firebase Cloud Function (`functions/index.js`)

The `resetVotes` function handles three types of operations:

- **`votes`** - Reset all candidate votes to 0
- **`voters`** - Reset all voter statuses to "not voted"
- **`all`** - Reset both votes and voters, optionally update total voters count

### 2. Frontend Integration (`admin.js`)

Three buttons in the admin panel now call the Firebase function:

- **Reset All Votes** - Calls with `action: 'votes'`
- **Reset Voter Statuses (Server)** - Calls with `action: 'voters'`
- **Reset All (Server-side)** - Calls with `action: 'all'` and optional `newTotal`

## Setup Instructions

### Step 1: Set the Admin Secret

The Firebase function is protected by a secret key to prevent unauthorized access. You need to configure this secret:

#### Option A: Using Firebase CLI (Recommended)

1. Open a terminal and navigate to your project directory:

   ```bash
   cd "c:\Users\Ripple\Downloads\Electronic Voting System"
   ```

2. Set the admin secret (replace `YOUR_STRONG_SECRET_HERE` with a strong random string):

   ```bash
   firebase functions:config:set admin.secret="YOUR_STRONG_SECRET_HERE"
   ```

3. Verify the configuration:
   ```bash
   firebase functions:config:get
   ```

#### Option B: Using Firebase Console

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project: `voting-machine-60e46`
3. Navigate to **Functions** → **Configuration**
4. Add a new configuration:
   - Key: `admin.secret`
   - Value: Your strong secret (e.g., a random 32-character string)

### Step 2: Update the Frontend Secret

Update the secret in `admin.js` (3 locations) - replace `YOUR_STRONG_SECRET` with the same secret you configured in Step 1:

1. **Reset All Votes button** (line 419)
2. **Reset Voter Statuses button** (line 464)
3. **Reset All button** (line 520)

Search for `"x-admin-secret": "YOUR_STRONG_SECRET"` and replace with your actual secret.

**Note:** The "Update Total Voters" button does NOT use the Firebase function - it writes directly to the database, so no secret is needed for that operation.

**Example:**

```javascript
headers: {
  "Content-Type": "application/json",
  "x-admin-secret": "a8f3c9e2b7d4f1e6c8a9b2d7e5f3c1a4"  // Your actual secret
}
```

### Step 3: Deploy the Firebase Function

1. Make sure you're in the project directory:

   ```bash
   cd "c:\Users\Ripple\Downloads\Electronic Voting System"
   ```

2. Deploy the function:

   ```bash
   firebase deploy --only functions
   ```

3. Wait for deployment to complete. You should see:
   ```
   ✔  functions[resetVotes(us-central1)] Successful update operation.
   ```

### Step 4: Test the Function

1. Log in to the admin panel
2. Navigate to the **Voting Results** section
3. Try the **Reset All Votes** button
4. Confirm the warning dialog
5. Check that votes are reset to 0

## Security Notes

### Important Security Considerations:

1. **Keep the secret secure**: Never commit the actual secret to version control
2. **Use a strong secret**: Generate a random string (at least 32 characters)
3. **Different secrets for environments**: Use different secrets for development/production
4. **HTTPS only**: The function only accepts HTTPS requests
5. **CORS enabled**: The function allows cross-origin requests from your domain

### Generating a Strong Secret

Use one of these methods to generate a secure secret:

**Using Node.js:**

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Using OpenSSL:**

```bash
openssl rand -hex 32
```

**Using PowerShell:**

```powershell
[System.Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Minimum 0 -Maximum 256 }))
```

## Function Endpoint

**Production URL:**

```
https://us-central1-voting-machine-60e46.cloudfunctions.net/resetVotes
```

**Request Format:**

```javascript
{
  "action": "votes" | "voters" | "all",
  "newTotal": 200  // Optional, only used with "all" action
}
```

**Response Format:**

```javascript
{
  "ok": true,
  "action": "votes",
  "newTotal": 200  // Only present if newTotal was provided
}
```

## Backup System

The function automatically creates backups before making changes:

- **Votes backup**: `/votes_backup/{timestamp}`
- **Voters backup**: `/voters_backup/{timestamp}`
- **Total voters backup**: `/totalVoters_backup/{timestamp}`

Timestamps are in ISO format with special characters replaced by hyphens.

## Troubleshooting

### Error: "Forbidden" (403)

- The secret in `admin.js` doesn't match the Firebase config
- Run `firebase functions:config:get` to verify the secret is set correctly

### Error: "HTTP 404"

- The function hasn't been deployed yet
- Run `firebase deploy --only functions`

### Error: "CORS policy"

- This shouldn't happen as CORS is enabled
- Check browser console for details

### Function doesn't respond

- Check Firebase Functions logs: `firebase functions:log`
- Verify the function is deployed: Check Firebase Console → Functions

## Additional Resources

- [Firebase Functions Documentation](https://firebase.google.com/docs/functions)
- [Firebase Functions Config](https://firebase.google.com/docs/functions/config-env)
- [CORS in Firebase Functions](https://firebase.google.com/docs/functions/http-events#using_existing_express_apps)

## Legacy Script

The original `reset-votes.js` script is still available for server-side operations if needed. However, the Firebase function is now the recommended approach as it:

- Doesn't require service account credentials on the client
- Works directly from the browser
- Includes built-in security with the secret key
- Automatically creates backups
