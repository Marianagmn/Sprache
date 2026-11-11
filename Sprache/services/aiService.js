import { api, isRemoteApiConfigured } from './apiService.js';

/**
 * Servicio de Tutor Conversacional y Generación de Ejercicios con Inteligencia Artificial (RF-137–149).
 * Opera en modo dual: consulta los endpoints remotos `/api/ai/chat` y `/api/ai/generate-exercise`
 * cuando hay conexión y backend configurado, y ofrece un motor pedagógico local autónomo
 * basado en reglas y niveles CEFR (A1–B2) cuando está sin conexión o en modo demo.
 */

export function generateLocalAiReply(message, level = 'A1') {
  const query = (message || '').trim().toLowerCase();
  const cleanLevel = (level || 'A1').replace(/Nivel\s+/i, '').trim().toUpperCase() || 'A1';

  // 1. Explicaciones gramaticales
  if (query.includes('acusativo') || query.includes('akkusativ')) {
    return {
      reply: 'En alemán, el acusativo (Akkusativ) señala el objeto directo de la acción. Solo el artículo masculino cambia: «der» pasa a «den», y «ein» pasa a «einen». Por ejemplo: «Ich habe einen Hund» (masculino) pero «Ich habe ein Buch» (neutro).',
      suggestions: ['¿Me das un ejemplo con femenino?', '¿Cuál es la diferencia con el dativo?', 'Generar ejercicio de acusativo'],
      grammarTip: 'Regla de oro: der -> den en acusativo. Die y das no cambian.',
    };
  }

  if (query.includes('dativo') || query.includes('dativ')) {
    return {
      reply: 'El dativo (Dativ) indica el objeto indirecto (quién recibe el beneficio/perjuicio) o acompaña preposiciones fijas: aus, bei, mit, nach, seit, von, zu. Los artículos cambian a: dem (masculino/neutro), der (femenino) y den + -n (plural). Ejemplo: «Ich helfe dem Mann».',
      suggestions: ['¿Qué preposiciones usan siempre dativo?', 'Generar ejercicio de dativo', 'Explícame Wechselpräpositionen'],
      grammarTip: 'Preposiciones fijas con dativo: aus, bei, mit, nach, seit, von, zu.',
    };
  }

  if (query.includes('perfekt') || query.includes('pasado')) {
    return {
      reply: 'El Perfekt es el tiempo pasado más usado en el alemán hablado. Se construye con «haben» o «sein» en presente (posición 2) + el participio II al final absoluto. Ejemplo: «Ich habe Deutsch gelernt» o «Ich bin nach Berlin gefahren» (con verbos de movimiento/cambio de estado).',
      suggestions: ['¿Cuándo se usa sein en Perfekt?', '¿Cómo se forman los regulares?', 'Generar ejercicio de Perfekt'],
      grammarTip: 'El auxiliar va en posición 2 y el participio al final de la frase.',
    };
  }

  if (query.includes('cómo se dice') || query.includes('como se dice') || query.includes('tradu')) {
    return {
      reply: 'Para traducir cualquier concepto en alemán, es esencial memorizar el sustantivo siempre junto con su género (der, die, das) y su forma plural. ¿Qué término específico te gustaría profundizar?',
      suggestions: ['¿Cuál es el plural?', 'Dame una frase de ejemplo', 'Generar ejercicio con esta palabra'],
      grammarTip: 'En alemán TODOS los sustantivos se escriben obligatoriamente con mayúscula inicial.',
    };
  }

  // 2. Saludos e inicio de conversación por nivel CEFR
  if (query.includes('hallo') || query.includes('guten') || query.includes('hola') || query.includes('hi')) {
    if (cleanLevel === 'A1') {
      return {
        reply: 'Hallo! Schön, dich kennenzulernen. Ich bin dein KI-Tutor für Deutsch. Wie geht es dir heute?',
        suggestions: ['Mir geht es gut, danke!', 'Wie heißt du?', 'Ich lerne Deutsch'],
        grammarTip: 'Para responder cómo estás, usa el dativo: «Mir geht es gut».',
      };
    }
    if (cleanLevel === 'A2') {
      return {
        reply: 'Guten Tag! Freut mich sehr, wieder mit dir Deutsch zu üben. Wie war dein Tag bisher? Was hast du heute Schönes gemacht?',
        suggestions: ['Heute habe ich gearbeitet.', 'Ich war im Park spazieren.', 'Ich habe heute Deutsch gelernt.'],
        grammarTip: 'Aprovecha para responder usando el Perfekt («habe gemacht»).',
      };
    }
    if (cleanLevel === 'B1') {
      return {
        reply: 'Hallo! Schön, dass du da bist. Heute können wir über interessante Themen diskutieren: Freizeit, Arbeit oder Zukunftspläne. Worüber möchtest du sprechen?',
        suggestions: ['Über meine Pläne für das Wochenende', 'Über nachhaltige Mobilität', 'Über meine Arbeit'],
        grammarTip: 'Intenta usar conectores subordinantes («weil», «obwohl», «dass»).',
      };
    }
    return {
      reply: 'Guten Tag! Willkommen zurück. Auf B2-Niveau können wir komplexe Diskussionen führen, Argumente abwägen und feine Nuancen beleuchten. Welches Thema interessiert dich heute?',
      suggestions: ['Digitalisierung und Datenschutz', 'Herausforderungen der Energiewende', 'Moderne Arbeitswelt'],
      grammarTip: 'Aplica giros de Konjunktiv II y voz pasiva para matizar tus opiniones.',
    };
  }

  // 3. Situación comunicativa (Café, restaurante)
  if (query.includes('café') || query.includes('kaffee') || query.includes('restaurant') || query.includes('pedir')) {
    return {
      reply: 'Guten Tag! Willkommen im Café Sprache. Was darf ich Ihnen bringen? Wir haben frischen Kaffee, Tee und Kuchen.',
      suggestions: ['Ich möchte einen Kaffee bitte.', 'Haben Sie auch Apfelkuchen?', 'Was kostet der Kaffee?'],
      grammarTip: '«Ich möchte...» es la fórmula cortés por excelencia para pedir consumiciones.',
    };
  }

  // 4. Respuesta pedagógica estándar
  return {
    reply: 'Das ist ein interessanter Satz! Ich bin dein Deutsch-Tutor. Du kannst mit mir frei auf Deutsch schreiben, Fragen zur Grammatik stellen oder dir Übungen erstellen lassen.',
    suggestions: ['Practicar una conversación', 'Explícame el acusativo', 'Generar un ejercicio interactivo'],
  };
}

export function generateLocalExercise(level = 'A1', preferredType = null) {
  const cleanLevel = (level || 'A1').replace(/Nivel\s+/i, '').trim().toUpperCase() || 'A1';
  const type = preferredType || (cleanLevel === 'A1' ? 'multiple-choice' : cleanLevel === 'A2' ? 'word-order' : 'fill-blanks');

  if (cleanLevel === 'A1') {
    return {
      id: `ai-ex-a1-${Date.now()}`,
      type: 'multiple-choice',
      level: 'A1',
      prompt: '¿Cómo se saluda formalmente por la mañana en alemán?',
      options: ['Guten Morgen', 'Gute Nacht', 'Tschüss', 'Auf Wiedersehen'],
      answer: 'Guten Morgen',
      explanation: '«Guten Morgen» se usa formal e informalmente desde primera hora hasta el mediodía.',
      vocabulary: {
        term: 'Guten Morgen',
        translation: 'Buenos días',
      },
    };
  }

  if (cleanLevel === 'A2') {
    return {
      id: `ai-ex-a2-${Date.now()}`,
      type: 'word-order',
      level: 'A2',
      prompt: 'Ordena la frase en presente respetando la regla del verbo en posición 2:',
      words: ['Heute', 'trinke', 'ich', 'einen', 'Kaffee'],
      answer: 'Heute trinke ich einen Kaffee',
      explanation: 'Al iniciar la frase con un complemento temporal («Heute»), el verbo pasa a segunda posición (inversión sujeto-verbo).',
    };
  }

  if (cleanLevel === 'B1') {
    return {
      id: `ai-ex-b1-${Date.now()}`,
      type: 'fill-blanks',
      level: 'B1',
      prompt: 'Completa con el conector de causa que envía el verbo al final: «Ich bleibe zu Hause, ___ es regnet.»',
      answer: 'weil',
      hint: 'Significa «porque» y es una conjunción subordinante.',
      explanation: '«Weil» introduce una oración subordinada causal donde el verbo conjugado va al final.',
    };
  }

  return {
    id: `ai-ex-b2-${Date.now()}`,
    type: 'fill-blanks',
    level: 'B2',
    prompt: 'Completa con la forma adecuada de Konjunktiv II: «Wenn ich mehr Zeit hätte, ___ ich mehr reisen.»',
    answer: 'würde',
    hint: 'Forma condicional con infinitivo.',
    explanation: '«würde + Infinitiv» se utiliza para formular hipótesis en presente o futuro.',
  };
}

export async function chatWithAiTutor({ message, level = 'A1', topic = null }) {
  if (isRemoteApiConfigured) {
    try {
      const response = await api.post('/ai/chat', { message, level, topic }, { maxRetries: 1 });
      if (response && response.reply) {
        return response;
      }
    } catch (err) {
      // Fallback a motor local ante fallo de red
    }
  }
  return generateLocalAiReply(message, level);
}

export async function generateAiExercise({ level = 'A1', topic = null, type = null }) {
  if (isRemoteApiConfigured) {
    try {
      const response = await api.post('/ai/generate-exercise', { level, topic, type }, { maxRetries: 1 });
      if (response && response.exercise) {
        return response.exercise;
      }
    } catch (err) {
      // Fallback a motor local ante fallo de red
    }
  }
  return generateLocalExercise(level, type);
}
