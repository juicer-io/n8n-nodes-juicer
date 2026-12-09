# Changelog

## 0.2.0

Needs the unified publishing release of the Juicer API (channels and posts shared between the dashboard and the API).

- New node **Juicer Publishing**:
  - Post: Create (now, scheduled or as a draft), Edit, Publish Now, Get, Get Many, Delete, Retry and Get Analytics.
  - Channel: Get Connect Link, Get Many, Get Reconnect Link and Disconnect (with Force).
  - Works on the channels connected in the Juicer dashboard as well as through the API. Usable as an AI agent tool.
- New node **Juicer Publishing Trigger**: starts a workflow when a post is published or fails, or a publishing channel expires.
- Errors with objects in their details (for example the per-channel reasons of a refused post) now show those details instead of failing to format them.
- Edit, Publish Now and Delete wait and try again (for up to about 30 seconds) while a post that was just created or scheduled is still being handed to the networks, instead of failing with `post_in_handoff`.
- The webhook setup of Juicer Trigger moved into a shared module used by both triggers. No change in behaviour.

## 0.1.4

- Post > Search: find posts whose text or author contains a word, across one or more feeds, with optional date and platform filters and Return All. Feeds are required, because an account-wide text search can time out; a search that still takes too long now says how to narrow it.
- Fix: Return All dropped the other query parameters. Post and Feed > Get Many ignored their filters, and Social Data > Search Posts lost its term, when Return All was on.

## 0.1.3

Changes requested in n8n's verification review:

- Feed > Create: Sync Interval moved into an Additional Fields collection.
- Feed > Get: Include Sources moved into an Options collection.
- Social Data > Search Posts: Term Type is marked as a mode picker (no expressions), since Reddit and Google need it.

Workflows built on 0.1.2 or earlier with these two fields set need them re-entered in their new place.

## 0.1.2

- Search Posts retries a platform once when it fails for a temporary reason (timeout or upstream error). Failed platforms spend no credits.
- When a platform still fails while others succeed, the output now includes one item for it with `error: true`, `platform`, `error_code` and `message`, instead of a silently partial result.

## 0.1.1

- No code changes. First release published through npm trusted publishing from GitHub Actions, with no stored token.

## 0.1.0

First release.

- Juicer node: Social Data (Search Posts, Look Up Profiles), Feed (Create, Get, Get Many, Update, Get Embed Code, Delete), Source (Add, Get Many, Remove) and Post (Get Many, Get, Approve, Reject). Usable as an AI agent tool.
- Juicer Trigger: New Posts, Social Account Expiring and Social Account Expired, with webhook signature checks.
- Example workflows: daily social digest, brand mention alert and weekly competitor tracker.
