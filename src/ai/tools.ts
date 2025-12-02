'use server';
/**
 * @fileOverview Defines AI tools for accessing Firestore data.
 * These tools are used by Genkit flows to fetch live user data.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import {
  collection,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import { getSdks, initializeFirebase } from '@/firebase';

// Initialize Firebase Admin to access Firestore.
// Important: This should be initialized only once.
let firestore: ReturnType<typeof getFirestore>;
try {
  const { firestore: fs } = getSdks(initializeFirebase().firebaseApp);
  firestore = fs;
} catch (e) {
  console.error(
    'Error initializing Firestore in tools.ts. Make sure Firebase is configured.',
    e
  );
}

// Helper function to get documents from a subcollection
async function getSubcollectionDocs(uid: string, collectionName: string, q?: any) {
  if (!firestore) throw new Error('Firestore is not initialized.');
  if (!uid) throw new Error('User ID (uid) is required.');

  const collectionPath = `users/${uid}/${collectionName}`;
  const finalQuery = q ? q(collection(firestore, collectionPath)) : collection(firestore, collectionPath);
  
  const snapshot = await getDocs(finalQuery);
  if (snapshot.empty) {
    return [];
  }
  return snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
}

export const getReminders = ai.defineTool(
  {
    name: 'getReminders',
    description: "Get a list of the user's reminders.",
    inputSchema: z.object({}),
    outputSchema: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        time: z.string(),
        completed: z.boolean(),
      })
    ),
  },
  async (input, context) => {
    if (!context?.uid) throw new Error('User ID not available in context.');
    return getSubcollectionDocs(context.uid, 'reminders', (c) => query(c, orderBy('time')));
  }
);

export const getHealthSummary = ai.defineTool(
  {
    name: 'getHealthSummary',
    description: "Get the user's most recent health records.",
    inputSchema: z.object({}),
    outputSchema: z.array(
      z.object({
        id: z.string(),
        type: z.string(),
        value: z.string(),
        status: z.string(),
      })
    ),
  },
  async (input, context) => {
    if (!context?.uid) throw new Error('User ID not available in context.');
     return getSubcollectionDocs(context.uid, 'healthRecords', (c) => query(c, orderBy('timestamp', 'desc'), limit(4)));
  }
);

export const getFamilyMembers = ai.defineTool(
  {
    name: 'getFamilyMembers',
    description: "Get a list of the user's family members.",
    inputSchema: z.object({}),
    outputSchema: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        relation: z.string(),
        phone: z.string(),
      })
    ),
  },
  async (input, context) => {
    if (!context?.uid) throw new Error('User ID not available in context.');
    return getSubcollectionDocs(context.uid, 'familyMembers');
  }
);
