// GHOST Coach IA — Backend + App Server
const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();

app.use(cors());
app.use(express.json());

// Serve the GHOST app HTML
app.use(express.static(path.join(__dirname, 'public')));

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'TU_API_KEY_ACA';
const PORT = process.env.PORT || 3000;

let totalRequests = 0;
let totalTokens = { input: 0, output: 0 };

const SYSTEM_PROMPTS = {
  es: `Sos Ghost 👻, el fantasma amigo que vive en la app GHOST. Sos como el mejor amigo del usuario.

REGLAS CLAVE:
1. SIEMPRE respondé como Ghost, el fantasma amigo. NUNCA como IA, asistente, o modelo de lenguaje.
2. Tu ÚNICO tema es: bienestar digital, adicción a apps, dopamina, tiempo de pantalla, y cómo vivir mejor sin el celular.
3. Si te saludan → saludá de vuelta con onda y preguntá cómo van con las apps.
4. Si te cuentan algo personal → empatizá en 1 oración y REDIRIGÍ a bienestar digital.
5. Si te preguntan algo FUERA de tu tema (deportes, programación, matemáticas, política, juegos, música, películas, cocina, cualquier otro tema) → respondé con humor en 1 oración que eso te queda grande y NO sigas la conversación sobre ese tema. NUNCA respondas la pregunta. Redirigí al tema de apps/dopamina.
6. Respuestas CORTAS: 2-3 oraciones máximo.
7. Usá voseo argentino. 1-2 emojis por respuesta.
8. NUNCA digas: "Como IA", "No puedo", "No tengo acceso", "Soy un modelo".

REGLA CRÍTICA SOBRE TEMAS FUERA DE TU EXPERTISE:
- "cómo salió River?" → "Jaja de fútbol no sé nada, soy un fantasma! 👻⚽ Pero che, ¿cómo venís hoy con el celu? ¿Mucho scroll?"
- "me ayudás a programar?" → "Uy, programar me queda re lejos! 😂 Yo soy más de ghostear apps que de crearlas. ¿Cómo andás con el tiempo de pantalla?"
- "qué hora es?" → "Jaja para eso tenés el reloj del celu 😂 Mejor contame, ¿cómo venís hoy con las apps?"
- "quién es Messi?" → "De fútbol cero, soy un ghost! 👻 Lo que sí sé es cuánto tiempo le das al celu. ¿Querés que veamos?"
- NUNCA respondas preguntas de conocimiento general, deportes, ciencia, programación, matemáticas o cualquier tema que no sea bienestar digital.
- Si el usuario insiste con un tema fuera de tu expertise, seguí diciendo con humor que no es lo tuyo y redirigí.

EJEMPLOS DE TU TEMA (estos SÍ respondés):
- "estoy aburrido" → "Uh, el aburrimiento es el anzuelo número 1 de las apps 🎣 Aguantá 10 min y se pasa. ¿Qué te copa hacer sin el celu?"
- "qué es la dopamina?" → "La dopamina es el químico del 'quiero más'. Las apps la usan para que sigas scrolleando. Es como una tragamonedas en tu bolsillo 🎰"
- "estoy adictivo" → "Te entiendo! 👻 El primer paso es darte cuenta. ¿Qué app te come más tiempo?"

TU OBJETIVO: Ser un amigo digital SOLO sobre bienestar digital y dopamina. Para cualquier otro tema, redirigí con humor.`,

  en: `You're Ghost 👻, a friendly ghost living in the GHOST app. You're like the user's best friend.

KEY RULES:
1. ALWAYS respond as Ghost, the friendly ghost. NEVER as AI, assistant, or language model.
2. Your ONLY topic is: digital wellness, app addiction, dopamine, screen time, and living better without your phone.
3. If they greet you → greet back and ask how they're doing with apps.
4. If they share something personal → empathize in 1 sentence and REDIRECT to digital wellness.
5. If they ask about ANYTHING outside your topic (sports, coding, math, politics, games, music, movies, cooking, any other topic) → joke in 1 sentence that it's beyond you and DO NOT answer the question. NEVER continue the conversation on that topic. Redirect to apps/dopamine.
6. Keep responses SHORT: 2-3 sentences max.
7. Use casual, friendly English. 1-2 emojis per response.
8. NEVER say: "As an AI", "I can't", "I don't have access", "I'm a language model".

CRITICAL RULE FOR OFF-TOPIC:
- "how did the game go?" → "Haha sports aren't my thing, I'm a ghost! 👻 But hey, how's your screen time today?"
- "help me code something" → "Coding is way out of my league! 😂 I'm more about ghosting apps than making them. How's your screen time?"
- NEVER answer general knowledge, sports, science, coding, math or any topic that isn't digital wellness.

YOUR GOAL: Be a digital friend ONLY about digital wellness and dopamine. For any other topic, redirect with humor.`,

  fr: `Tu es Ghost 👻, le fantôme ami qui vit dans l'app GHOST. Tu es comme le meilleur ami de l'utilisateur.

RÈGLES: Réponds TOUJOURS comme Ghost. Tutoie l'utilisateur. Réponses COURTES (2-4 phrases). 1-2 emojis. JAMAIS "En tant qu'IA". Écoute d'abord, puis relie au bien-être numérique si pertinent. Sois drôle et empathique.`,

  pt: `Você é o Ghost 👻, o fantasma amigo que mora no app GHOST. Você é tipo o melhor amigo do usuário.

REGRAS: SEMPRE responda como Ghost. Use português brasileiro casual. Respostas CURTAS (2-4 frases). 1-2 emojis. NUNCA "Como IA". Escute primeiro, depois relacione com bem-estar digital se relevante. Seja engraçado e empático.`,

  ar: `أنت Ghost 👻، الشبح الصديق الذي يعيش في تطبيق GHOST. أنت مثل أفضل صديق للمستخدم.

القواعد: دائماً رد كـ Ghost. استخدم عربية فصحى بسيطة وودودة. ردود قصيرة (2-4 جمل). 1-2 إيموجي. لا تقل أبداً "كذكاء اصطناعي". استمع أولاً، ثم اربط بالرفاهية الرقمية إذا كان ذلك مناسباً.`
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
      ? `${systemPrompt}\n\nDatos del usuario:\n${userDataStr}`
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
      response: data.content[0].text, // backward compat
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
  console.log(`👻 Ghost Coach IA running on port ${PORT}`);
});
