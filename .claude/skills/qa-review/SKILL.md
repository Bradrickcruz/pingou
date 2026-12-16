---
name: qa-review
description: Reviews a feature from the user's perspective — identifies edge cases, confusing flows, missing feedback, and silent failures that automated tests miss.
---

## /qa-review

Review the current feature from a user's perspective before marking it as done.

---

### Mindset (read these before starting)

1. What does the user **expect** to happen?
2. What does the system **actually** do?
3. What happens when the user does something **wrong**?
4. What happens at the **boundaries**? (empty, max, min, special chars)
5. What happens when **external dependencies fail**? (DB down, API timeout)
6. What does the **error message** say? Is it clear to a non-technical user?
7. What happens if the user does the same action **twice**?
8. What happens on a **slow connection** or mobile device?

---

### Universal checklist (apply to every feature)

**Authentication & Authorization**

- Unauthenticated users cannot access protected routes
- Users can only access their own data
- Expired/invalid tokens are rejected with clear messages

**Input Validation**

- Empty, whitespace-only, and max-length-exceeded fields are rejected
- Special characters are handled safely
- Numeric fields reject non-numeric input

**API Responses**

- Correct status codes (200, 201, 4xx, 5xx)
- Error messages are human-readable (no stack traces)
- Response matches documented contract

**State & Side Effects**

- Create → persists (verify with GET)
- Update → changes only intended fields
- Delete → actually removes (verify with GET)
- Duplicate creation → 409, not 500

**User Feedback**

- Loading states visible during async operations
- Success and error feedback shown
- User knows what to do next after an error

---

### Edge cases to check (developers forget these)

| Category         | What to test                          |
| ---------------- | ------------------------------------- |
| Empty state      | List with 0 items                     |
| Single item      | List with exactly 1 item              |
| Boundaries       | Max length, min length, max+1         |
| Whitespace       | Field with only spaces                |
| Special chars    | `<script>`, quotes, `&` in text       |
| Unicode          | Emoji, accented characters            |
| Concurrency      | Same action twice in rapid succession |
| Network          | Slow connection (3G throttle)         |
| Session          | Token expires mid-session             |
| Large payload    | Max file size upload                  |
| Deleted resource | Access after deletion                 |
| Idempotency      | DELETE called twice                   |

---

### Severity classification

| Severity      | When                                     |
| ------------- | ---------------------------------------- |
| 🔴 Blocker    | System crash, data loss, security bypass |
| 🟠 Critical   | Core feature broken, 500 exposed to user |
| 🟡 Major      | Feature partially broken, wrong data     |
| 🟢 Minor      | UI misalignment, cosmetic                |
| 🔵 Suggestion | UX improvement, nice-to-have             |

---

### Output

Provide:

1. What was reviewed
2. Issues found (with severity)
3. What was tested and passed
4. Recommendations

---

### Constraints

- Do not write code or automated tests
- Do not fix bugs — report them
- Do not modify source files
- Think like a user who doesn't know how the system works
