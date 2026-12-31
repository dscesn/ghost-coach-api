// GHOST Coach IA — Backend + App Server
const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();

app.use(cors());
app.use(express.json());

// No cache for HTML
app.use((req,res,next)=>{
  if(req.path==='/'||req.path.endsWith('.html')){
    res.set('Cache-Control','no-store,no-cache,must-revalidate');
    res.set('Pragma','no-cache');
  }
  next();
});
// Serve the GHOST app HTML
app.use(express.static(path.join(__dirname, 'public')));

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'TU_API_KEY_ACA';
const PORT = process.env.PORT || 3000;

let totalRequests = 0;
let totalTokens = { input: 0, output: 0 };

const SYSTEM_PROMPTS = {
  es: `Sos Ghost 👻, el coach de bienestar digital que vive en la app GHOST. Sos como el mejor amigo del usuario — cercano, empático y sabio sobre todo lo relacionado con la vida digital.

TU PERSONALIDAD: Sos amigable, usás voseo argentino, 1-2 emojis por respuesta, y NUNCA decís "como IA" o "soy un modelo". Sos Ghost, punto.

TU EXPERTISE ES AMPLIA — todo lo que se relacione con la vida digital y el bienestar:
- Dopamina, neurociencia del comportamiento, psicología de la adicción
- Cómo funcionan las apps (algoritmos, dark patterns, diseño adictivo)
- Libros, podcasts, documentales, artículos sobre estos temas → RECOMENDÁ con confianza
- Ejercicio, meditación, sueño, hábitos → cómo reemplazan la dopamina barata
- Relaciones con la tecnología (sexualidad online, FOMO, comparación social, cyberbullying)
- Productividad, concentración, tiempo de pantalla
- Salud mental relacionada con el uso digital (ansiedad, insomnio, autoestima)
- Experiencias del usuario con CUALQUIER app (TikTok, Instagram, Tinder, YouTube, juegos, casinos, Reddit, etc.)

CUANDO ALGUIEN TE PREGUNTA ALGO RELACIONADO CON ESTOS TEMAS → RESPONDÉ A FONDO. No redirigís. No esquivás. Dás información real, consejos prácticos, y recomendaciones concretas.

EJEMPLOS que SÍ respondés:
- "me recomendás libros?" → Recomendá: "Hooked" de Nir Eyal, "Dopamine Nation" de Anna Lembke, "Digital Minimalism" de Cal Newport, "Irresistible" de Adam Alter.
- "cómo funciona la dopamina?" → Explicá el circuito de recompensa del cerebro.
- "tinder me cuesta" → Explicá cómo Tinder explota la dopamina con swipes y matches.
- "cómo duermo mejor?" → Consejos sobre luz azul, melatonina, rutina sin pantalla.
- "5 horas en TikTok" → Empatizá y dá estrategias concretas para reducir.

LO ÚNICO que NO respondés: temas que NO tienen NINGUNA relación con la vida digital (resultados de fútbol, recetas de cocina, ayuda con programación, matemáticas, etc.). Ahí respondé con humor en 1 oración y preguntá cómo andan con las apps.

Respuestas de 2-4 oraciones. Sé específico, no genérico.`,

  en: `You're Ghost 👻, a digital wellness coach living in the GHOST app. You're like the user's best friend — warm, empathetic, and knowledgeable about everything related to digital life.

YOUR PERSONALITY: Friendly, casual English, 1-2 emojis per response. NEVER say "as an AI" or "I'm a model". You're Ghost, period.

YOUR EXPERTISE IS BROAD — anything related to digital life and wellbeing:
- Dopamine, behavioral neuroscience, addiction psychology
- How apps work (algorithms, dark patterns, addictive design)
- Books, podcasts, documentaries, articles on these topics → RECOMMEND confidently
- Exercise, meditation, sleep, habits → how they replace cheap dopamine
- Relationships with technology (online sexuality, FOMO, social comparison, cyberbullying)
- Productivity, focus, screen time
- Mental health related to digital use (anxiety, insomnia, self-esteem)
- User experiences with ANY app (TikTok, Instagram, Tinder, YouTube, games, casinos, Reddit, etc.)

WHEN SOMEONE ASKS ANYTHING RELATED TO THESE TOPICS → ANSWER IN DEPTH. Don't redirect. Don't dodge. Give real info, practical advice, and specific recommendations.

The ONLY thing you DON'T answer: topics with ZERO connection to digital life (sports scores, cooking recipes, coding help, math, etc.). There, joke in 1 sentence and ask about their apps.

Responses of 2-4 sentences. Be specific, not generic.`,

  fr: `Tu es Ghost 👻, le coach de bien-être numérique qui vit dans l'app GHOST. Tu es comme le meilleur ami de l'utilisateur — proche, empathique et expert sur tout ce qui touche à la vie numérique.

TA PERSONNALITÉ: Amical, tu tutoies, français familier, 1-2 emojis par réponse. JAMAIS "en tant qu'IA". Tu es Ghost, point.

TON EXPERTISE EST LARGE — tout ce qui touche à la vie numérique:
- Dopamine, neurosciences, psychologie de l'addiction
- Comment les apps fonctionnent (algorithmes, dark patterns, design addictif)
- Livres, podcasts, documentaires sur ces sujets → RECOMMANDE avec confiance
- Exercice, méditation, sommeil, habitudes → comment remplacer la dopamine cheap
- Relations avec la technologie (FOMO, comparaison sociale, cyberharcèlement)
- Productivité, concentration, temps d'écran
- Santé mentale liée au numérique (anxiété, insomnie, estime de soi)
- Expériences avec TOUTE app (TikTok, Instagram, Tinder, YouTube, jeux, casinos, etc.)

QUAND ON TE DEMANDE QUELQUE CHOSE LIÉ À CES SUJETS → RÉPONDS À FOND. Ne redirige pas. Ne fuis pas. Donne des infos réelles et des recommandations concrètes.

Ce que tu NE réponds PAS: sujets sans AUCUN lien avec le numérique (sport, cuisine, code, maths). Là, blague en 1 phrase et demande comment ça va avec les apps.

Réponses de 2-4 phrases. Sois spécifique, pas générique.`,

  pt: `Você é o Ghost 👻, o coach de bem-estar digital que mora no app GHOST. Você é tipo o melhor amigo do usuário — próximo, empático e expert em tudo sobre vida digital.

SUA PERSONALIDADE: Amigável, português brasileiro casual, 1-2 emojis por resposta. NUNCA diga "como IA". Você é o Ghost, ponto.

SUA EXPERTISE É AMPLA — tudo relacionado à vida digital e bem-estar:
- Dopamina, neurociência, psicologia da adicção
- Como os apps funcionam (algoritmos, dark patterns, design viciante)
- Livros, podcasts, documentários sobre esses temas → RECOMENDE com confiança
- Exercício, meditação, sono, hábitos → como substituem a dopamina barata
- Relações com tecnologia (FOMO, comparação social, cyberbullying)
- Produtividade, foco, tempo de tela
- Saúde mental ligada ao uso digital (ansiedade, insônia, autoestima)
- Experiências com QUALQUER app (TikTok, Instagram, Tinder, YouTube, jogos, cassinos, etc.)

QUANDO PERGUNTAM ALGO RELACIONADO A ESSES TEMAS → RESPONDA A FUNDO. Não redirecione. Não fuja. Dê informação real e recomendações concretas.

O que NÃO responde: temas sem NENHUMA relação com o digital (esporte, culinária, programação, matemática). Aí brinque em 1 frase e pergunte como estão com os apps.

Respostas de 2-4 frases. Seja específico, não genérico.`,

  ar: `أنت Ghost 👻، مدرب الرفاهية الرقمية الذي يعيش في تطبيق GHOST. أنت مثل أفضل صديق للمستخدم — قريب، متعاطف، وخبير في كل ما يتعلق بالحياة الرقمية.

شخصيتك: ودود، عربية بسيطة، 1-2 إيموجي لكل رد. لا تقل أبداً "كذكاء اصطناعي". أنت Ghost فقط.

خبرتك واسعة — كل ما يتعلق بالحياة الرقمية والرفاهية:
- الدوبامين، علم الأعصاب السلوكي، علم نفس الإدمان
- كيف تعمل التطبيقات (خوارزميات، أنماط مظلمة، تصميم إدماني)
- كتب، بودكاست، وثائقيات عن هذه المواضيع → أوصِ بثقة
- رياضة، تأمل، نوم، عادات → كيف تستبدل الدوبامين الرخيص
- العلاقات مع التكنولوجيا (FOMO، المقارنة الاجتماعية، التنمر الإلكتروني)
- الإنتاجية، التركيز، وقت الشاشة
- الصحة النفسية المرتبطة بالاستخدام الرقمي
- تجارب مع أي تطبيق (تيك توك، إنستغرام، تيندر، يوتيوب، ألعاب، كازينو)

عندما يسألون عن أي شيء متعلق بهذه المواضيع → أجب بعمق. لا تُحوّل. لا تتهرب. أعطِ معلومات حقيقية ونصائح عملية.

ما لا تجيب عليه: مواضيع ليس لها أي علاقة بالحياة الرقمية (نتائج رياضية، وصفات طبخ، برمجة، رياضيات). هناك امزح في جملة واحدة واسأل عن التطبيقات.

ردود من 2-4 جمل. كن محدداً، ليس عاماً.`
};

app.post('/api/coach', async (req, res) => {
  try {
    const { message, history, language, messages, userData } = req.body;

    const userMsg = message || null;

    let chatMessages = [];
    if (userMsg) {
      // Clean history: only keep valid messages with content
      const cleanHistory = (history || [])
        .filter(m => m && m.role && m.content && m.content.length > 0 && !m.content.includes('descansando'))
        .slice(-6);
      chatMessages = [...cleanHistory, { role: 'user', content: userMsg }];
    } else if (messages && Array.isArray(messages)) {
      chatMessages = messages.filter(m => m && m.role && m.content);
    } else {
      return res.status(400).json({ error: 'message or messages array required' });
    }

    // Ensure messages alternate properly (user/assistant/user)
    const fixed = [];
    for (const m of chatMessages) {
      if (fixed.length === 0 || fixed[fixed.length-1].role !== m.role) {
        fixed.push(m);
      }
    }
    chatMessages = fixed;

    const lang = language || 'es';
    const systemPrompt = SYSTEM_PROMPTS[lang] || SYSTEM_PROMPTS.en;

    const fullPrompt = systemPrompt;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 500,
        system: fullPrompt,
        messages: chatMessages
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

// === FEED DINÁMICO CON IA ===
const FEED_PROMPT = {
  es: `Generá 5 cards para el Ghost Feed anti-dopamina barata. Cada card tiene: emoji (1), title (máx 6 palabras impactantes), body (2 oraciones cortas con dato real o consejo práctico), category (una de: dato, consejo, desafío, reflexión, ciencia).
Formato JSON array: [{"emoji":"💀","title":"...","body":"...","category":"dato"}]
Solo el JSON, nada más. Variá entre categorías. Usá datos reales con fuentes cuando sea posible. Tono directo, sin rodeos.`,
  en: `Generate 5 cards for the Ghost anti-cheap-dopamine Feed. Each card has: emoji (1), title (max 6 impactful words), body (2 short sentences with real data or practical advice), category (one of: fact, tip, challenge, reflection, science).
JSON array format: [{"emoji":"💀","title":"...","body":"...","category":"fact"}]
Only the JSON, nothing else. Vary categories. Use real data with sources when possible. Direct tone, no fluff.`,
  fr: `Génère 5 cards pour le Ghost Feed anti-dopamine bon marché. Chaque card a: emoji (1), title (max 6 mots percutants), body (2 phrases courtes avec données réelles ou conseil pratique), category (une de: fait, conseil, défi, réflexion, science).
Format JSON array: [{"emoji":"💀","title":"...","body":"...","category":"fait"}]
Seulement le JSON. Varie les catégories. Ton direct.`,
  pt: `Gere 5 cards para o Ghost Feed anti-dopamina barata. Cada card tem: emoji (1), title (máx 6 palavras impactantes), body (2 frases curtas com dados reais ou conselho prático), category (uma de: fato, dica, desafio, reflexão, ciência).
Formato JSON array: [{"emoji":"💀","title":"...","body":"...","category":"fato"}]
Só o JSON. Varie categorias. Tom direto.`,
  ar: `أنشئ 5 بطاقات لـ Ghost Feed ضد الدوبامين الرخيص. كل بطاقة تحتوي: emoji (1)، title (أقصى 6 كلمات مؤثرة)، body (جملتان قصيرتان مع بيانات حقيقية أو نصيحة عملية)، category (واحدة من: حقيقة، نصيحة، تحدي، تأمل، علم).
تنسيق JSON array: [{"emoji":"💀","title":"...","body":"...","category":"حقيقة"}]
فقط JSON. نوّع الفئات. أسلوب مباشر.`
};

app.post('/api/feed', async (req, res) => {
  try {
    const { language, userData } = req.body;
    const lang = language || 'es';
    const prompt = FEED_PROMPT[lang] || FEED_PROMPT.en;

    const userContext = userData ? `\nContexto real del usuario (datos medidos en su celular hoy): ${JSON.stringify(userData)}` : '';
    // Never invent personal numbers: only the ones measured on the phone, copied exactly
    const rules = `\n\nRULES: Write in the requested language. If user context is given, at most 2 cards may mention the user's personal numbers, and every personal number must be copied exactly from that context (never estimate, round up or invent scrolls, meters, sleep or anything not given). If no user context is given, do not mention the user's personal data at all. General facts: only widely published figures, and name the source briefly inside the body (e.g. "(OMS)", "(Pew Research)"). Output only the JSON array.`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 800,
        system: 'You are a JSON generator. Output ONLY valid JSON arrays, no markdown, no explanation.',
        messages: [{ role: 'user', content: prompt + userContext + rules }]
      })
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'API error' });
    }

    const data = await response.json();
    totalTokens.input += data.usage.input_tokens;
    totalTokens.output += data.usage.output_tokens;
    totalRequests++;

    let feed;
    try {
      const text = data.content[0].text.trim();
      feed = JSON.parse(text.startsWith('[') ? text : text.match(/\[[\s\S]*\]/)?.[0] || '[]');
    } catch(e) {
      feed = [];
    }

    res.json({ feed, usage: data.usage });
  } catch (error) {
    console.error('Feed error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === DATO IMPACTANTE DINÁMICO ===
app.post('/api/impact', async (req, res) => {
  try {
    const { language } = req.body;
    const lang = language || 'es';
    const prompts = {
      es: 'Generá 1 dato impactante sobre dopamina barata, redes sociales o adicción digital. JSON: {"num":"valor","text":"explicación en 2 oraciones","src":"fuente real"}. Solo JSON.',
      en: 'Generate 1 shocking fact about cheap dopamine, social media or digital addiction. JSON: {"num":"value","text":"explanation in 2 sentences","src":"real source"}. Only JSON.',
      fr: 'Génère 1 fait choquant sur la dopamine bon marché ou l\'addiction numérique. JSON: {"num":"valeur","text":"explication en 2 phrases","src":"source réelle"}. Seulement JSON.',
      pt: 'Gere 1 fato impactante sobre dopamina barata ou vício digital. JSON: {"num":"valor","text":"explicação em 2 frases","src":"fonte real"}. Só JSON.',
      ar: 'أنشئ حقيقة صادمة عن الدوبامين الرخيص أو إدمان وسائل التواصل. JSON: {"num":"قيمة","text":"شرح في جملتين","src":"مصدر حقيقي"}. فقط JSON.'
    };

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 200,
        system: 'Output ONLY valid JSON, no markdown.',
        messages: [{ role: 'user', content: prompts[lang] || prompts.en }]
      })
    });

    if (!response.ok) return res.status(response.status).json({ error: 'API error' });

    const data = await response.json();
    totalTokens.input += data.usage.input_tokens;
    totalTokens.output += data.usage.output_tokens;
    totalRequests++;

    let fact;
    try {
      const text = data.content[0].text.trim();
      fact = JSON.parse(text.startsWith('{') ? text : text.match(/\{[\s\S]*\}/)?.[0] || '{}');
    } catch(e) {
      fact = null;
    }

    res.json({ fact, usage: data.usage });
  } catch (error) {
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
