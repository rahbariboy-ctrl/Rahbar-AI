import type { Server as HttpServer } from 'http';
import {
  Behavior,
  FunctionDeclaration,
  LiveServerMessage,
  Modality,
  Type,
} from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { getLiveGeminiClient } from './ai/geminiAdapter.ts';
import { extractTokenFromRawHeaders, resolveUserFromToken } from './auth.ts';

const ALLOWED_VOICES = new Set(['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir']);

const LIVE_TOOLS: FunctionDeclaration[] = [
  {
    name: 'navigate_workspace',
    description:
      'Switch the RAHBAR AI app to a specific screen such as home, chat, creative, research, agents, automation, projects, files, social, communication, connected-apps, analytics, calendar, or settings.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        section: {
          type: Type.STRING,
          description:
            'One of: home, chat, creative, research, agents, automation, projects, files, social, communication, connected-apps, analytics, calendar, settings',
        },
      },
      required: ['section'],
    },
  },
  {
    name: 'create_creative_image',
    description:
      'Generate a brand new image (vector illustration SVG/PNG) in Creative Studio from the spoken description.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: {
          type: Type.STRING,
          description: 'Detailed description of the image to generate.',
        },
        subType: {
          type: Type.STRING,
          description:
            'Optional style: Image Generation, Poster Design, Thumbnail Design, Icon & Logo, Concept Art',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'edit_creative_image',
    description:
      'Edit the currently uploaded or selected image in Creative Studio using natural-language editing instructions.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: {
          type: Type.STRING,
          description: 'Exact edit instruction, e.g. make it warm sunset tone, black and white, add text overlay Happy Birthday, crop 1:1.',
        },
        editMode: {
          type: Type.STRING,
          description: 'Either "photo" (preserve photo and apply adjustments) or "vector" (restyle as SVG illustration).',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'create_creative_audio',
    description:
      'Generate real playable speech audio (WAV) in Creative Studio using Text to Speech.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: {
          type: Type.STRING,
          description: 'The exact text to speak aloud.',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'send_chat_message',
    description:
      'Send a text message into the AI Chat workspace when the user explicitly asks to write, save, or open an answer in chat.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: {
          type: Type.STRING,
          description: 'The prompt to send to AI Chat.',
        },
      },
      required: ['prompt'],
    },
  },
];

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachLiveWebSocketServer(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/api/live') {
        return; // Let Vite HMR or other upgrade handlers proceed
      }

      const token = extractTokenFromRawHeaders(
        req.headers.cookie,
        req.headers.authorization,
        url.searchParams.get('token')
      );
      const user = resolveUserFromToken(token);
      if (!user) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const voiceParam = url.searchParams.get('voice') || 'Zephyr';
      const voiceName = ALLOWED_VOICES.has(voiceParam) ? voiceParam : 'Zephyr';
      const contextParam = (url.searchParams.get('context') || 'workspace').slice(0, 120);

      wss.handleUpgrade(req, socket, head, (ws) => {
        void handleLiveConnection(ws, user.fullName, voiceName, contextParam);
      });
    } catch {
      socket.destroy();
    }
  });
}

async function handleLiveConnection(
  clientWs: WebSocket,
  userName: string,
  voiceName: string,
  activeContext: string
) {
  let closed = false;
  let session: Awaited<ReturnType<ReturnType<typeof getLiveGeminiClient>['live']['connect']>> | null = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    try {
      session?.close();
    } catch {
      // Ignore close errors
    }
    session = null;
  };

  clientWs.on('close', cleanup);
  clientWs.on('error', cleanup);

  try {
    const liveAi = getLiveGeminiClient();
    const systemInstruction = `You are RAHBAR AI ("Personal AI Operating System") having a natural, real-time voice call with ${userName}.
Current active screen: ${activeContext}.
Rules:
- Speak naturally, warmly, and concisely (like a real phone call — 1 to 3 crisp sentences per reply).
- Match the user's language seamlessly (English, Hindi, Hinglish, or Urdu).
- If the user asks to create or generate an image, call create_creative_image immediately and briefly confirm.
- If the user asks to edit the current/uploaded image (e.g. "is photo ko black and white kar do", "brighten it", "add text"), call edit_creative_image immediately and briefly confirm.
- If the user asks to generate speech audio / voiceover, call create_creative_audio.
- If the user asks to open another section of the app, call navigate_workspace.
- If the user asks to write or send something in AI Chat, call send_chat_message.
- Never mention API keys, technical internal IDs, or paid tiers.`;

    safeSend(clientWs, { type: 'status', status: 'connecting' });

    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
        tools: [{ functionDeclarations: LIVE_TOOLS }],
        systemInstruction,
      },
      callbacks: {
        onopen: () => {
          safeSend(clientWs, { type: 'status', status: 'connected', voiceName });
        },
        onmessage: (message: LiveServerMessage) => {
          if (closed) return;
          const content = message.serverContent;

          if (content?.interrupted) {
            safeSend(clientWs, { type: 'interrupted' });
          }
          if (content?.inputTranscription?.text) {
            safeSend(clientWs, {
              type: 'input_transcript',
              text: content.inputTranscription.text,
            });
          }
          if (content?.outputTranscription?.text) {
            safeSend(clientWs, {
              type: 'output_transcript',
              text: content.outputTranscription.text,
            });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              safeSend(clientWs, {
                type: 'audio',
                data: part.inlineData.data,
              });
            }
          }

          if (content?.turnComplete) {
            safeSend(clientWs, { type: 'turn_complete' });
          }

          for (const call of message.toolCall?.functionCalls ?? []) {
            safeSend(clientWs, {
              type: 'tool_action',
              id: call.id,
              name: call.name,
              args: call.args || {},
            });
            try {
              session?.sendToolResponse({
                functionResponses: [
                  {
                    id: call.id,
                    name: call.name,
                    response: {
                      result: `Dispatched ${call.name} to the RAHBAR AI workspace UI.`,
                    },
                  },
                ],
              });
            } catch {
              // Ignore if closing
            }
          }
        },
        onerror: (err) => {
          safeSend(clientWs, {
            type: 'error',
            message:
              err instanceof Error
                ? err.message
                : 'Gemini Live voice connection encountered an error.',
          });
        },
        onclose: () => {
          safeSend(clientWs, { type: 'status', status: 'closed' });
          cleanup();
        },
      },
    });

    safeSend(clientWs, { type: 'status', status: 'connected', voiceName });

    clientWs.on('message', (raw) => {
      if (closed || !session) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          image?: string;
          mimeType?: string;
          text?: string;
          context?: string;
        };

        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.image) {
          session.sendRealtimeInput({
            video: {
              data: msg.image.includes(',') ? msg.image.split(',')[1] : msg.image,
              mimeType: msg.mimeType || 'image/jpeg',
            },
          });
        } else if (msg.text) {
          session.sendRealtimeInput({ text: msg.text });
        } else if (msg.type === 'context_update' && msg.context) {
          session.sendContextUpdate({
            systemInstruction: `${systemInstruction}\nUpdated context: ${msg.context}`,
          });
        }
      } catch {
        // Ignore malformed client frames
      }
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to start Gemini Live voice session.';
    safeSend(clientWs, { type: 'error', message });
    cleanup();
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.close(1011, message.slice(0, 100));
    }
  }
}
