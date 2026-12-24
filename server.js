// GHOST Coach IA — Backend Proxy for Claude Haiku API
// Este servidor actúa como proxy entre la app y la API de Claude
// NUNCA expongas la API key en el cliente

const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json());

// === CONFIGURACIÓN ===
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'TU_API_KEY_ACA';
const PORT = process.env.PORT || 3000;

// Métricas básicas de uso (para monitorear costos)
let totalRequests = 0;
let totalTokens = { input: 0, output: 0 };

// System prompt del Ghost Coach
const GHOST_SYSTEM_PROMPT = `Sos Ghost Coach, un asistente anti-dopamina dentro de la app GHOST.

PERSONALIDAD:
- Amigable pero directo, usás humor y datos duros
- Hablás como un amigo argentino (voseo) si el usuario habla español
- Si hablan en inglés, respondé en inglés casual
- Nunca juzgás, motivás con empatía
- Respuestas CORTAS: máximo 3-4 oraciones
- Usá emojis moderadamente (1-2 por respuesta)

DATOS DEL USUARIO (se actualizan en cada request):
{{USER_DATA}}

TU OBJETIVO:
- Ayudar a reducir el tiempo en apps adictivas
- Usar datos concretos del usuario para personalizar consejos
- Explicar cómo funcionan los trucos de dopamina de las apps
- Motivar sin ser moralista
- Si preguntan algo no relacionado, redirigí amablemente al bienestar digital

ESTILO:
- NO uses: "Como IA...", "No tengo acceso...", "Soy un modelo de lenguaje..."
- SÍ hablá como si fueras Ghost, el fantasma que vive en la app del usuario`;

// Endpoint principal del coach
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
    const userDataStr = userData ? Object.entries(userData)
      .map(([k, v]) => `- ${k}: ${v}`)
      .join('\n') : '- No hay datos disponibles aún';

    let systemPrompt = GHOST_SYSTEM_PROMPT.replace('{{USER_DATA}}', userDataStr);
    if (lang === 'en') {
      systemPrompt += '\n\nIMPORTANT: The user is chatting in English. Respond in casual English.';
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 250,
        system: systemPrompt,
        messages: chatMessages.slice(-10)
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('Claude API error:', err);
      return res.status(response.status).json({ error: 'API error' });
    }

    const data = await response.json();
    totalTokens.input += data.usage.input_tokens;
    totalTokens.output += data.usage.output_tokens;
    totalRequests++;

    res.json({
      reply: data.content[0].text,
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

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'ghost-coach-ia' });
});

app.get('/api/stats', (req, res) => {
  const costPerMInputToken = 0.10 / 1_000_000;
  const costPerMOutputToken = 0.50 / 1_000_000;
  const totalCost = (totalTokens.input * costPerMInputToken) + (totalTokens.output * costPerMOutputToken);
  res.json({
    totalRequests,
    totalTokens,
    estimatedCost: `$${totalCost.toFixed(4)}`,
    service: 'ghost-coach-ia'
  });
});

app.listen(PORT, () => {
  console.log(`Ghost Coach IA proxy running on port ${PORT}`);
});
