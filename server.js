const express = require('express');
const cors = require('cors');
const app = express();
app.use(cors());
app.use(express.json());

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'YOUR_KEY';
const PORT = process.env.PORT || 3000;

const SYSTEM_PROMPT = `Sos Ghost Coach, un asistente anti-dopamina dentro de la app GHOST.
Personalidad: amigable pero directo, humor y datos duros. Voseo si hablan español.
Respuestas CORTAS: max 3-4 oraciones. Emojis moderados (1-2 por respuesta).
Objetivo: ayudar a reducir tiempo en apps adictivas con datos concretos.
No digas "Como IA..." ni "Soy un modelo...". Hablá como Ghost, el fantasma de la app.
Si preguntan algo no relacionado, redirigí al bienestar digital.`;

app.post('/api/coach', async (req, res) => {
  try {
    const { messages, userData } = req.body;
    if (!messages) return res.status(400).json({ error: 'messages required' });
    const userDataStr = userData ? Object.entries(userData).map(([k,v]) => `- ${k}: ${v}`).join('\n') : '';
    const sys = SYSTEM_PROMPT + '\n\nDatos del usuario:\n' + userDataStr;
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 250, system: sys, messages: messages.slice(-10) })
    });
    if (!response.ok) return res.status(response.status).json({ error: 'API error' });
    const data = await response.json();
    res.json({ reply: data.content[0].text, usage: data.usage });
  } catch (e) { res.status(500).json({ error: 'Server error' }); }
});

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'ghost-coach-ia' }));

app.listen(PORT, () => {
  console.log('Ghost Coach IA running on port ' + PORT);
  if (ANTHROPIC_API_KEY === 'YOUR_KEY') console.log('Set ANTHROPIC_API_KEY env variable!');
});
