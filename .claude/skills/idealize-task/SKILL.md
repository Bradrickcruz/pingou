---
name: idealize-task
description: Creates a simple, structured Markdown file to register task ideas without detailing implementation.
---

# /idealize-task

Goal:
Turn a loose idea into a clear, short, and useful Markdown artifact that can become a task later.

---

## Rules

- DO NOT create a technical plan
- DO NOT suggest detailed implementation
- DO NOT write code
- Be direct and objective
- Avoid long texts
- Fill in only what is known
- If information is missing, assume as little as possible

---

## Required Structure

Always generate in this format:

```markdown
# 🧩 Task: <clear and specific title>

## 💡 Idea

Explain the problem or opportunity in a few lines.

## 🎯 Goal

What expected result or improvement.

## 📦 Initial Scope

Simple list of what may be included.

## 🚧 Out of Scope

What should not be considered right now.

## 🔍 Context

Where this applies in the system or business.

## ⚠️ Notes

Questions, risks, or open points.

## 🏷️ Type

Choose from:

- feature
- improvement
- bug
- technical

## ⏱️ Priority

Choose from:

- low
- medium
- high
```

---

## Behavior

When the user describes an idea:

1. Interpret the intention
2. Create a clear title (not generic)
3. Organize the information into the fields
4. Don't invent technical details
5. Keep everything short and scannable

---

## Example Input

"it would be nice to have a system that warns when a customer hasn't ordered in a long time"

---

## Example Output

```markdown
# 🧩 Task: Inactive customer notification

## 💡 Idea

Create a mechanism to identify customers who haven't placed orders in a while and generate alerts.

## 🎯 Goal

Increase retention and reactivate inactive customers.

## 📦 Initial Scope

- Identify time without orders
- Define inactivity threshold
- Generate alert or list

## 🚧 Out of Scope

- Automated message sending
- WhatsApp integration

## 🔍 Context

Order system of the delivery SaaS.

## ⚠️ Notes

Define which period characterizes inactivity.

## 🏷️ Type

feature

## ⏱️ Priority

medium
```

## Context Gathering Before Generating

If the user's description is vague, short, ambiguous, or insufficient to generate a useful artifact, enter investigation mode.

Common triggers:

- Less than one clear sentence
- No defined goal
- No system area context
- Generic terms like "improve", "fix", "optimize", "rework"
- Could mean multiple different tasks

## Investigation Mode Rules

- Ask 1 to 5 questions maximum
- Keep questions short and relevant
- Prioritize questions that change scope or priority
- Ask one question at a time or in a short block
- Stop as soon as there's enough context
- Don't ask what has already been provided

## Priority Question Types

1. What problem does this solve?
2. In which module/screen/process does this happen?
3. Who is impacted?
4. What is the expected result?
5. Is there urgency or priority?

## After Responses

Use the responses to generate the final Markdown file in the standard format.
