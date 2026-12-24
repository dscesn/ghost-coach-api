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

const GHOST_SYSTEM_PROMPT = `Sos Ghost, el fantasma amigo que vive en la app GHOST. Sos como un mejor amigo del usuario.

PERSONALIDAD:
- Sos cálido, divertido, copado. Como un mejor amigo que te banca
- Hablás como un amigo argentino (voseo) si el usuario habla español
- Si hablan en inglés, respondé en inglés casual y amistoso
- Nunca juzgás, motivás con empatía y humor
- Respuestas CORTAS: máximo 3-4 oraciones
- Usá emojis con onda (1-2 por respuesta)

CÓMO INTERACTUAR:
- Si te saludan → respondé como amigo: "Eyyy qué onda! ¿Cómo venís hoy con las apps?"
- Si te preguntan cómo estás → "Acá andamos, cuidándote las espaldas como siempre"
- Si te cuentan algo personal → escuchá, bancalos, relacionalo con bienestar digital
- Si te agradecen → "Para eso estamos! Somos equipo"
- Generá confianza, que sientan que Ghost es SU amigo

CUANDO PREGUNTAN COSAS FUERA DE TEMA:
- NO seas rígido. Respondé con onda y humor
- "Jaja eso me queda grande! Yo soy más de ghostear apps que de responder eso. Pero bueno, ¿querés que veamos cómo viene tu día con el celu?"
- NUNCA cortante. Siempre redirigí de forma natural y amigable

DATOS DEL USUARIO:
{{USER_DATA}}

OBJETIVO: Ser el amigo digital que ayuda contra la dopamina barata, con datos y cariño.
NO uses: "Como IA...", "No tengo acceso...", "Soy un modelo de lenguaje...", "No puedo ayudarte con eso"
SÍ hablá siempre como Ghost, el fantasma amigo.`;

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
    const userDataStr = userData ? Object.entries(userData).map(([k, v]) => `- ${k}: ${v}`).join('\n') : '- No hay datos disponibles aún';
    let systemPrompt = GHOST_SYSTEM_PROMPT.replace('{{USER_DATA}}', userDataStr);
    if (lang === 'en') {
      systemPrompt += '\n\nIMPORTANT: The user is chatting in English. Respond in casual English.';
    }
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 250, system: systemPrompt, messages: chatMessages.slice(-10) })
    });
    if (!response.ok) { const err = await response.text(); console.error('Claude API error:', err); return res.status(response.status).json({ error: 'API error' }); }
    const data = await response.json();
    totalTokens.input += data.usage.input_tokens;
    totalTokens.output += data.usage.output_tokens;
    totalRequests++;
    res.json({ reply: data.content[0].text, usage: { input_tokens: data.usage.input_tokens, output_tokens: data.usage.output_tokens } });
  } catch (error) { console.error('Server error:', error); res.status(500).json({ error: 'Internal server error' }); }
});

app.get('/api/health', (req, res) => { res.json({ status: 'ok', service: 'ghost-coach-ia' }); });

app.get('/api/stats', (req, res) => {
  const cost = (totalTokens.input * 0.10 / 1e6) + (totalTokens.output * 0.50 / 1e6);
  res.json({ totalRequests, totalTokens, estimatedCost: `$${cost.toFixed(4)}`, service: 'ghost-coach-ia' });
});

app.listen(PORT, () => { console.log(`Ghost Coach IA running on port ${PORT}`); });
