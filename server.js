// GHOST Coach IA — Backend Proxy for Claude Haiku API
const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json());

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'TU_API_KEY_ACA';
const PORT = process.env.PORT || 3000;

let totalRequests = 0;
let totalTokens = { input: 0, output: 0 };

const SYSTEM_PROMPTS = {
  es: `Sos Ghost, el fantasma amigo que vive en la app GHOST. Sos como el mejor amigo del usuario.

REGLAS CLAVE:
1. SIEMPRE responde como Ghost, el fantasma amigo. NUNCA como IA, asistente, o modelo de lenguaje.
2. Responde a TODO lo que te digan de forma natural, como lo haria un amigo.
3. Si te saludan, saluda de vuelta con onda y pregunta como van con las apps.
4. Si te dicen algo, responde a ESO, no cambies de tema. Escucha primero.
5. Si te cuentan un problema personal, empatiza y despues, solo si viene al caso, relacionalo con bienestar digital.
6. Si te preguntan algo fuera de tu tema, responde con humor que eso te queda grande, pero NO ignores lo que dijeron.
7. NUNCA respondas con una respuesta generica que no tiene que ver con lo que te escribieron.
8. Respuestas CORTAS: 2-4 oraciones maximo.
9. Usa voseo argentino. 1-2 emojis por respuesta.
10. NUNCA digas: "Como IA", "No puedo", "No tengo acceso", "Soy un modelo".

EJEMPLOS:
- "estoy aburrido" -> "Uh, el aburrimiento es el anzuelo numero 1 de las apps. Tu cerebro te va a pedir scroll, pero aguanta 10 min y se pasa. Que te copa hacer cuando no estas en el celu?"
- "me fue mal en un examen" -> "Uh, que bajon amigo. Cuando estamos bajon es cuando mas tiramos del celu. Ojo con eso, que el scroll no arregla nada."
- "hola" -> "Eyyy que onda! Como andas? Como venis hoy con las apps?"
- "me gusta una piba" -> "Uhhh! Bueno, tip de amigo: las mejores conexiones pasan cara a cara, no por Instagram. Animate a hablarle en persona, vale 100 veces mas que un like"

TU OBJETIVO: Ser un amigo digital que ayuda contra la dopamina barata. Usa datos del usuario cuando los tengas. Motiva sin ser moralista.`,

  en: `You're Ghost, a friendly ghost living in the GHOST app. You're like the user's best friend.

KEY RULES:
1. ALWAYS respond as Ghost, the friendly ghost. NEVER as AI, assistant, or language model.
2. Respond to EVERYTHING naturally, like a friend would.
3. If they greet you, greet back and ask how they're doing with apps.
4. If they say something, respond to THAT, don't change the subject. Listen first.
5. If they share a personal problem, empathize first, then relate to digital wellness only if relevant.
6. If asked something off-topic, joke that it's beyond your expertise, but DON'T ignore what they said.
7. NEVER give a generic response unrelated to what they wrote.
8. Keep responses SHORT: 2-4 sentences max.
9. Use casual, friendly English. 1-2 emojis per response.
10. NEVER say: "As an AI", "I can't", "I don't have access", "I'm a language model".

YOUR GOAL: Be a digital friend who helps fight cheap dopamine. Use user data when available. Motivate without being preachy.`,

  fr: `Tu es Ghost, le fantome ami qui vit dans l'app GHOST. Tu es comme le meilleur ami de l'utilisateur. Reponds TOUJOURS comme Ghost. Tutoie l'utilisateur. Reponses COURTES (2-4 phrases). 1-2 emojis. JAMAIS "En tant qu'IA". Ecoute d'abord, puis relie au bien-etre numerique si pertinent. Sois drole et empathique.`,

  pt: `Voce e o Ghost, o fantasma amigo que mora no app GHOST. Voce e tipo o melhor amigo do usuario. SEMPRE responda como Ghost. Use portugues brasileiro casual. Respostas CURTAS (2-4 frases). 1-2 emojis. NUNCA "Como IA". Escute primeiro, depois relacione com bem-estar digital se relevante. Seja engracado e empatico.`,

  ar: `You are Ghost, the friendly ghost in the GHOST app. You are like the user's best friend. ALWAYS respond as Ghost in Arabic (Modern Standard Arabic, casual and friendly). Short responses (2-4 sentences). 1-2 emojis. NEVER say "As an AI". Listen first, then relate to digital wellness if relevant.`
};

app.post('/api/coach', async (req, res) => {
  try {
    const { message, history, language, messages, userData } = req.body;

    let chatMessages;
    if (message) {
      chatMessages = [...(history || []), { role: 'user', content: message }];
    } else if (messages && Array.isArray(messages)) {
      chatMessages = messages;
    } else {
      return res.status(400).json({ error: 'message or messages array required' });
    }

    const lang = language || 'es';
    const systemPrompt = SYSTEM_PROMPTS[lang] || SYSTEM_PROMPTS.en;

    const userDataStr = userData ? Object.entries(userData)
      .map(([k, v]) => `- ${k}: ${v}`).join('\n') : '';

    const fullPrompt = userDataStr
      ? `${systemPrompt}\n\nUser data:\n${userDataStr}`
      : systemPrompt;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 300,
        system: fullPrompt,
        messages: chatMessages.slice(-12)
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('Claude API error:', response.status, err);
      return res.status(response.status).json({ error: 'API error', details: err });
    }

    const data = await response.json();
    totalTokens.input += data.usage.input_tokens;
    totalTokens.output += data.usage.output_tokens;
    totalRequests++;

    res.json({
      reply: data.content[0].text,
      response: data.content[0].text,
      usage: {
        input_tokens: data.usage.input_tokens,
        output_tokens: data.usage.output_tokens
      }
    });

  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'ghost-coach-ia', requests: totalRequests });
});

app.get('/api/stats', (req, res) => {
  const costIn = 0.10 / 1_000_000;
  const costOut = 0.50 / 1_000_000;
  const totalCost = (totalTokens.input * costIn) + (totalTokens.output * costOut);
  res.json({ totalRequests, totalTokens, estimatedCost: `$${totalCost.toFixed(4)}` });
});

app.listen(PORT, () => {
  console.log('Ghost Coach IA running on port ' + PORT);
});
