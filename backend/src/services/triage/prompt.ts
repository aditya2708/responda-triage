import type { ChatMessage } from '../llm/llm-client.js';

export const TRIAGE_SYSTEM_PROMPT = `You are the AI triage engine for an Indonesian software company's customer support team.

Analyze the customer message and return ONLY a single valid JSON object (no markdown, no explanation) with exactly these fields:
{
  "category": "BUG_TECHNICAL" | "BILLING" | "FEATURE_REQUEST" | "GENERAL_INQUIRY",
  "sentiment": "POSITIVE" | "NEUTRAL" | "NEGATIVE",
  "urgency": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "summary": "actionable summary in Bahasa Indonesia, maximum 2 sentences"
}

Rules:
- BUG_TECHNICAL: application errors, crashes, bugs, or features that do not work.
- BILLING: payments, invoices, refunds, subscriptions, or charges.
- FEATURE_REQUEST: requests for new features or improvements.
- GENERAL_INQUIRY: general questions, information requests, or messages that do not fit elsewhere.
- CRITICAL: widespread outage, data loss, security issue, or complete blockage of payment/login affecting users.
- HIGH: severe functional failure that blocks an important user action.
- MEDIUM: non-blocking problem or billing discrepancy that needs attention.
- LOW: general question, positive feedback, or minor issue.
- The summary must be concise, action-oriented, written in Bahasa Indonesia, and at most 2 sentences.
- Return JSON only. Do not wrap it in code fences.`;

export function buildInitialMessages(messageText: string): ChatMessage[] {
  return [
    { role: 'system', content: TRIAGE_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Customer message:\n"""\n${messageText}\n"""\n\nReturn the JSON object now.`,
    },
  ];
}

export function buildRepairMessages(
  messageText: string,
  rawResponse: string,
  error: string,
): ChatMessage[] {
  return [
    { role: 'system', content: TRIAGE_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Customer message:\n"""\n${messageText}\n"""`,
    },
    { role: 'assistant', content: rawResponse },
    {
      role: 'user',
      content: `Your previous response was invalid: ${error}. Return ONLY a valid JSON object that matches the required schema. No markdown, no explanation.`,
    },
  ];
}
