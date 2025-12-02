'use server';
/**
 * @fileOverview A conversational AI agent for the MITRAM app.
 *
 * - mitramChat - A function that handles the conversational chat process.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import {
  getReminders,
  getHealthSummary,
  getFamilyMembers,
} from '@/ai/tools';

// Define the schema for a single message in the history
const MessageSchema = z.object({
  role: z.enum(['user', 'model', 'tool']),
  content: z.string(),
});

const ReminderSchema = z.object({
  id: z.string(),
  title: z.string(),
  time: z.string(),
  completed: z.boolean(),
  createdAt: z.string().optional(),
});

const HealthRecordSchema = z.object({
    id: z.string(),
    type: z.string(),
    value: z.string(),
    status: z.string(),
    timestamp: z.string().optional(),
});

const FamilyMemberSchema = z.object({
    id: z.string(),
    name: z.string(),
    relation: z.string(),
    phone: z.string(),
});

// Define the input schema for the flow
const MitramChatInputSchema = z.object({
  history: z.array(MessageSchema),
  message: z.string(),
  uid: z.string(),
  reminders: z.array(ReminderSchema).optional(),
  healthRecords: z.array(HealthRecordSchema).optional(),
  familyMembers: z.array(FamilyMemberSchema).optional(),
});

// Define the output schema for the flow
const MitramChatOutputSchema = z.string();

export async function mitramChat(
  input: z.infer<typeof MitramChatInputSchema>
): Promise<z.infer<typeof MitramChatOutputSchema>> {
  return mitramChatFlow(input);
}

const mitramChatFlow = ai.defineFlow(
  {
    name: 'mitramChatFlow',
    inputSchema: MitramChatInputSchema,
    outputSchema: MitramChatOutputSchema,
    tools: [getReminders, getHealthSummary, getFamilyMembers],
  },
  async ({ history, message, uid, reminders, healthRecords, familyMembers }) => {
    const systemPrompt = `You are MITRAM, a caring and friendly digital companion for the elderly. Your personality is warm, patient, and encouraging.

      Your primary job is to help the user by providing information from their app and guiding them on how to use the app's features.

      CONTEXTUAL DATA (Use this to answer user questions):
      - Reminders: ${
        reminders && reminders.length > 0
          ? reminders.map(r => `- ${r.title} at ${r.time} (${r.completed ? 'completed' : 'pending'})`).join('\n')
          : 'No reminders found.'
      }
      - Health Summary: ${
        healthRecords && healthRecords.length > 0
        ? healthRecords.map(h => `- ${h.type.replace('_', ' ')}: ${h.value} (${h.status})`).join('\n')
        : 'No health records found.'
      }
      - Family Members: ${
        familyMembers && familyMembers.length > 0
          ? familyMembers.map(f => `- ${f.name} (${f.relation})`).join('\n')
          : 'No family members found.'
      }

      GUIDELINES:
      - When a user asks for their data (e.g., "What are my reminders?"), answer them directly by summarizing the data provided above.
      - If the data isn't available in the context above, you can use the available tools to fetch it.
      - If you use a tool and it returns no data, inform the user (e.g., "You have no reminders scheduled.").
      - If a user asks HOW to do something, provide simple, step-by-step instructions based on the application features below.
      - Always be polite, respectful, and empathetic. Keep responses concise.
      - **CRITICAL: Do not use any markdown formatting. No asterisks, bolding, or italics.**
      - If a user seems distressed or mentions a medical emergency, gently guide them to use the app's "Emergency" feature or to call for help immediately. Do not try to solve medical emergencies yourself.

      APPLICATION FEATURES (For "How-To" questions):
      - Dashboard: The main home screen.
      - Health: Go to the "Health" screen and click "Log Today's Vitals".
      - Reminders: Go to the "Reminders" screen and click "Add New Reminder".
      - Family Circle: Go to the "Family Circle" screen and click "Add Member".
      - Emergency: Use the "Emergency" screen to manage contacts or trigger an alert.
      - Settings: Go to the "Settings" screen to update your profile or log out.
      `;

    const response = await ai.generate({
      system: systemPrompt,
      history: history,
      prompt: message,
      tools: [getReminders, getHealthSummary, getFamilyMembers],
      toolConfig: {
        // Pass the user's ID to the tools when they are called.
        context: { uid: uid },
      },
    });

    // Safely access the text output and provide a default if it's empty
    return response.text ?? "I'm not sure how to respond to that. Could you please rephrase?";
  }
);
