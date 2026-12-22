import axios from 'axios';
import { API_BASE_URL } from './api';

// Share the app's backend address without attaching login tokens to public requests.
const healthApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

/**
 * Send a symptom check request (initial or follow-up).
 * @param {string} message - User's symptom description or follow-up message
 * @param {Array} conversationHistory - Previous messages [{role, content}]
 * @param {number|null} age - Optional patient age
 * @param {string|null} gender - Optional patient gender
 * @param {AbortSignal} [signal] - Cancels the request when the chat is reset.
 * @returns {Promise<Object>} SymptomCheckResponse
 */
export const checkSymptoms = async (message, conversationHistory = [], age = null, gender = null, signal) => {
  const payload = { message, conversationHistory };
  if (age) payload.age = age;
  if (gender) payload.gender = gender;

  const { data } = await healthApi.post('/health-assistant/check', payload, { signal });
  if (typeof data?.aiResponse !== 'string' || !data.aiResponse.trim()) {
    throw new Error('Missing health assistant reply');
  }
  return data;
};
