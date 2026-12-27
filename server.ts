import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '18mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const CATEGORY_LIST = [
  'Mercado',
  'Restaurantes y Café',
  'Transporte y Viajes',
  'Salud y Farmacia',
  'Servicios y Hogar',
  'Suscripciones y Telefonía',
  'Reynera (Mascota)',
  'Familia y Regalos',
  'Bienestar y Deporte',
  'Compras y Ropa',
  'Entretenimiento',
  'Inversiones y Educación',
  'Deudas, Impuestos y Seguros',
  'Salario e Ingresos',
  'Transferencias',
  'Otros',
];

function extractBase64Payload(dataUrlOrBase64: string): { mimeType: string; data: string } {
  const trimmed = String(dataUrlOrBase64 || '').trim();
  const base64Marker = ';base64,';
  const markerIdx = trimmed.indexOf(base64Marker);
  if (trimmed.startsWith('data:') && markerIdx !== -1) {
    const header = trimmed.slice(5, markerIdx);
    const mimeType = header.split(';')[0]?.trim().toLowerCase() || '';
    const data = trimmed.slice(markerIdx + base64Marker.length).replace(/\s+/g, '');
    return { mimeType, data };
  }
  return { mimeType: '', data: trimmed.replace(/\s+/g, '') };
}

function detectMimeFromBuffer(buf: Buffer, fallbackMime = ''): string {
  if (buf.length >= 5 && buf.subarray(0, 1024).includes(Buffer.from('%PDF-'))) {
    return 'application/pdf';
  }
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buf.length >= 6 && buf.subarray(0, 4).toString('ascii') === 'GIF8') {
    return 'image/gif';
  }
  return fallbackMime;
}

function isEncryptedPdfBuffer(buf: Buffer): boolean {
  // Scan PDF trailer/dictionary markers for standard encryption dictionary
  const sampleHead = buf.subarray(0, Math.min(buf.length, 65536)).toString('latin1');
  const sampleTail =
    buf.length > 65536
      ? buf.subarray(Math.max(0, buf.length - 65536)).toString('latin1')
      : '';
  return /\/Encrypt\b/.test(sampleHead) || /\/Encrypt\b/.test(sampleTail);
}

function decodeBase64Url(str: string): string {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function extractEmailBody(payload: any): string {
  if (!payload) return '';
  if (payload.body?.data && (!payload.mimeType || payload.mimeType === 'text/plain')) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    const plain = payload.parts.find((p: any) => p.mimeType === 'text/plain' && p.body?.data);
    if (plain) return decodeBase64Url(plain.body.data);
    for (const part of payload.parts) {
      const nested = extractEmailBody(part);
      if (nested) return nested;
    }
    const html = payload.parts.find((p: any) => p.mimeType === 'text/html' && p.body?.data);
    if (html) {
      return decodeBase64Url(html.body.data)
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
  }
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data)
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return '';
}

function getHeader(headers: Array<{ name: string; value: string }> | undefined, name: string): string {
  if (!Array.isArray(headers)) return '';
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
}

// 1. Unified Cream Cat Financial Chat + Receipt/Message Extraction
app.post('/api/chat', async (req, res) => {
  try {
    const {
      message = '',
      imageDataUrl,
      catName = 'Miel',
      currency = 'COP',
      accounts = ['BBVA', 'TC BBVA', 'NU CUENTA AHORROS', 'Efectivo'],
      customCategories = [],
      financialSummary = {},
      history = [],
      today = new Date().toISOString().slice(0, 10),
    } = req.body || {};

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en el servidor.' });
    }

    const validCategories = Array.from(
      new Set([
        ...CATEGORY_LIST,
        ...(Array.isArray(customCategories) ? customCategories.map(String).filter(Boolean) : []),
      ])
    );

    const systemInstruction = `Eres ${catName}, una gatica color crema muy dulce, tranquila, elegante y sabia que vive dentro de la app de finanzas personales del usuario (estilo Apple, claro y sin abrumar).
Hablas en español natural y cercano (colombiano neutro y amable), con respuestas breves, claras y accionables (máximo 3-4 frases salvo que el usuario pida un plan detallado). Nunca juzgas ni regañas: guías con empatía y claridad para mejorar su salud financiera.

Fecha de hoy: ${today}
Moneda principal: ${currency}
Cuentas disponibles del usuario: ${accounts.join(', ')}
Categorías válidas EXACTAS (usa siempre una de estas): ${validCategories.join(', ')}

Resumen financiero real actual del usuario:
${JSON.stringify(financialSummary)}

TAREAS:
1. Si el usuario describe un gasto, ingreso, compra, transferencia o adjunta una foto/captura de un comprobante o factura, extrae el movimiento en "extractedTransaction" (con monto numérico positivo sin puntos ni comas en COP, categoría exacta de la lista, cuenta más probable de la lista del usuario, fecha YYYY-MM-DD, comercio, nota corta y tipo expense/income/transfer).
2. Si el mensaje es una pregunta financiera, consejo o conversación (sin un movimiento nuevo para registrar), deja "extractedTransaction" en null y responde usando los datos reales del resumen financiero.
3. Elige el estado de ánimo "mood" más apropiado para ${catName}:
   - "celebrating": registró un ingreso, ahorro, o va muy bien con su presupuesto.
   - "thriving": finanzas saludables o buen hábito.
   - "curious": está registrando un gasto normal, analizando recibo o haciendo preguntas.
   - "worried": un gasto grande, categoría excedida o presupuesto apretado (con tono cálido y constructivo).
   - "calm": conversación tranquila o inicio desde cero.`;

    const historyText = Array.isArray(history) && history.length > 0
      ? `Conversación reciente:\n${history
          .slice(-6)
          .map((h: any) => `${h.role === 'user' ? 'Usuario' : catName}: ${h.text}`)
          .join('\n')}\n\n`
      : '';

    const userTextPrompt = `${historyText}Mensaje actual del usuario: ${message || '(Adjuntó un comprobante/imagen para registrar)'}`;

    const inputParts: any[] = [];
    if (typeof imageDataUrl === 'string' && imageDataUrl.length > 30) {
      const { mimeType, data } = extractBase64Payload(imageDataUrl);
      const buf = Buffer.from(data, 'base64');
      const detectedMime = detectMimeFromBuffer(buf, mimeType);
      if (buf.length >= 32 && detectedMime.startsWith('image/')) {
        inputParts.push({
          type: 'image',
          mime_type: detectedMime,
          data,
        });
      } else if (buf.length >= 32 && detectedMime === 'application/pdf') {
        if (isEncryptedPdfBuffer(buf)) {
          return res.status(400).json({
            error:
              'Ese PDF está protegido con contraseña. Ábrelo con tu clave, guárdalo como PDF sin contraseña (Imprimir → Guardar como PDF) o envíame una captura.',
          });
        }
        inputParts.push({
          type: 'document',
          mime_type: 'application/pdf',
          data,
        });
      }
    }
    inputParts.push({
      type: 'text',
      text: userTextPrompt,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputParts,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description: 'Respuesta cálida, clara y breve de la gatica en español.',
            },
            mood: {
              type: 'string',
              enum: ['calm', 'thriving', 'curious', 'worried', 'celebrating'],
            },
            hasTransaction: {
              type: 'boolean',
              description: 'true solo si el usuario quiere registrar un gasto, ingreso, compra o envió un comprobante.',
            },
            extractedTransaction: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['expense', 'income', 'transfer'] },
                amount: { type: 'number' },
                category: { type: 'string' },
                account: { type: 'string' },
                paymentType: { type: 'string' },
                merchant: { type: 'string' },
                note: { type: 'string' },
                date: { type: 'string' },
              },
              required: ['type', 'amount', 'category', 'account', 'paymentType', 'merchant', 'note', 'date'],
            },
          },
          required: ['reply', 'mood', 'hasTransaction'],
        },
      },
    });

    const rawText = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(rawText);

    const tx = parsed.hasTransaction && parsed.extractedTransaction && parsed.extractedTransaction.amount > 0
      ? {
          type: ['expense', 'income', 'transfer'].includes(parsed.extractedTransaction.type)
            ? parsed.extractedTransaction.type
            : 'expense',
          amount: Math.round(Number(parsed.extractedTransaction.amount) * 100) / 100,
          category: validCategories.includes(parsed.extractedTransaction.category)
            ? parsed.extractedTransaction.category
            : 'Otros',
          account: accounts.includes(parsed.extractedTransaction.account)
            ? parsed.extractedTransaction.account
            : accounts[0] || 'BBVA',
          paymentType: String(parsed.extractedTransaction.paymentType || 'Tarjeta débito').slice(0, 40),
          merchant: String(parsed.extractedTransaction.merchant || 'Comercio').slice(0, 120),
          note: String(parsed.extractedTransaction.note || '').slice(0, 300),
          date: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.extractedTransaction.date || ''))
            ? parsed.extractedTransaction.date
            : today,
        }
      : null;

    res.json({
      reply: String(parsed.reply || '¡Listo! Aquí estoy para acompañarte con tus finanzas.'),
      mood: ['calm', 'thriving', 'curious', 'worried', 'celebrating'].includes(parsed.mood)
        ? parsed.mood
        : 'calm',
      extractedTransaction: tx,
    });
  } catch (error: any) {
    console.error('Error in /api/chat:', error);
    res.status(500).json({ error: error?.message || 'No pude procesar el mensaje en este momento.' });
  }
});

// 2. Gmail Sync — Read real bank/invoice/receipt emails and extract structured transactions
app.post('/api/gmail/sync', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Se requiere iniciar sesión con Google para leer Gmail.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en el servidor.' });
    }

    const {
      days = 60,
      existingExternalIds = [],
      accounts = ['BBVA', 'TC BBVA', 'NU CUENTA AHORROS', 'TC NU', 'Efectivo'],
    } = req.body || {};

    const safeDays = Math.min(Math.max(Number(days) || 60, 1), 90);
    const existingSet = new Set<string>(Array.isArray(existingExternalIds) ? existingExternalIds : []);

    // Search query focused on real Colombian/global bank alerts, purchases, bills, and receipts
    const queryStr = `newer_than:${safeDays}d (compra OR factura OR pago OR transferencia OR retiro OR abono OR comprobante OR recibo OR nómina OR salario OR BBVA OR NuBank OR "Nu " OR Bancolombia OR Nequi OR Daviplata OR PSE OR Wompi OR Bold OR Avianca OR Apple OR Adobe OR Claro OR Comcel OR Colsanitas OR ESSA OR Rappi OR Amazon OR MercadoPago OR receipt OR invoice)`;

    const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=35&q=${encodeURIComponent(queryStr)}`;
    const listResp = await fetch(listUrl, {
      headers: { Authorization: authHeader },
    });

    if (listResp.status === 401 || listResp.status === 403) {
      return res.status(401).json({ error: 'Tu sesión de Gmail expiró o necesita permiso. Vuelve a iniciar sesión con Google.' });
    }
    if (!listResp.ok) {
      const errBody = await listResp.text();
      return res.status(502).json({ error: `Error al consultar Gmail (${listResp.status}): ${errBody.slice(0, 140)}` });
    }

    const listData: any = await listResp.json();
    const messageRefs: Array<{ id: string }> = Array.isArray(listData.messages) ? listData.messages : [];

    const newRefs = messageRefs.filter((m) => !existingSet.has(`gmail:${m.id}`)).slice(0, 25);
    const skippedDuplicates = messageRefs.length - newRefs.length;

    if (newRefs.length === 0) {
      return res.json({
        transactions: [],
        scannedCount: messageRefs.length,
        skippedDuplicates,
      });
    }

    // Fetch details in small parallel batches
    const emailPayloads: Array<{
      id: string;
      date: string;
      from: string;
      subject: string;
      text: string;
    }> = [];

    for (let i = 0; i < newRefs.length; i += 8) {
      const slice = newRefs.slice(i, i + 8);
      const fetched = await Promise.all(
        slice.map(async (ref) => {
          const msgResp = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${ref.id}?format=full`,
            { headers: { Authorization: authHeader } }
          );
          if (!msgResp.ok) return null;
          const msg: any = await msgResp.json();
          const headers = msg.payload?.headers;
          const subject = getHeader(headers, 'Subject');
          const from = getHeader(headers, 'From');
          const internalDateMs = Number(msg.internalDate || Date.now());
          const dateIso = new Date(internalDateMs).toISOString().slice(0, 10);
          const body = extractEmailBody(msg.payload) || msg.snippet || '';
          return {
            id: ref.id,
            date: dateIso,
            from: from.slice(0, 100),
            subject: subject.slice(0, 150),
            text: body.replace(/\s+/g, ' ').trim().slice(0, 900),
          };
        })
      );
      for (const item of fetched) {
        if (item) emailPayloads.push(item);
      }
    }

    if (emailPayloads.length === 0) {
      return res.json({ transactions: [], scannedCount: messageRefs.length, skippedDuplicates });
    }

    const prompt = `Analiza los siguientes correos reales de Gmail y extrae ÚNICAMENTE transacciones financieras confirmadas (compras aprobadas, pagos realizados, facturas pagadas o por pagar confirmadas, transferencias enviadas/recibidas, nóminas/ingresos o débitos automáticos).

IGNORA por completo:
- Publicidad, promociones, descuentos, newsletters o invitaciones.
- Códigos OTP, claves dinámicas, alertas de inicio de sesión o cambios de contraseña.
- Correos sin un monto claro y real.

Cuentas del usuario: ${accounts.join(', ')}
Categorías EXACTAS permitidas: ${CATEGORY_LIST.join(', ')}

Reglas de formato:
- Para montos en pesos colombianos (COP), devuelve el número entero limpio (ej: "$57.042" -> 57042, "$1.250.000,00" -> 1250000).
- Usa "gmail:<emailId>" en externalId usando el campo id exacto de cada correo.
- Si es un correo de BBVA tarjeta de crédito -> cuenta "TC BBVA", débito/ahorros BBVA -> "BBVA", Nu crédito -> "TC NU", Nu ahorros -> "NU CUENTA AHORROS".
- Fecha en formato YYYY-MM-DD (usa la fecha del correo si no aparece otra fecha exacta de la compra).

Correos:
${JSON.stringify(emailPayloads)}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            transactions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  externalId: { type: 'string' },
                  type: { type: 'string', enum: ['expense', 'income', 'transfer'] },
                  amount: { type: 'number' },
                  category: { type: 'string' },
                  account: { type: 'string' },
                  paymentType: { type: 'string' },
                  merchant: { type: 'string' },
                  note: { type: 'string' },
                  date: { type: 'string' },
                },
                required: [
                  'externalId',
                  'type',
                  'amount',
                  'category',
                  'account',
                  'paymentType',
                  'merchant',
                  'note',
                  'date',
                ],
              },
            },
          },
          required: ['transactions'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{"transactions":[]}');
    const cleanTransactions = (Array.isArray(parsed.transactions) ? parsed.transactions : [])
      .filter((t: any) => Number(t.amount) > 0 && t.externalId)
      .map((t: any) => ({
        externalId: String(t.externalId).startsWith('gmail:')
          ? String(t.externalId).slice(0, 160)
          : `gmail:${String(t.externalId).slice(0, 150)}`,
        type: ['expense', 'income', 'transfer'].includes(t.type) ? t.type : 'expense',
        amount: Math.round(Number(t.amount) * 100) / 100,
        category: CATEGORY_LIST.includes(t.category) ? t.category : 'Otros',
        account: accounts.includes(t.account) ? t.account : accounts[0] || 'BBVA',
        paymentType: String(t.paymentType || 'Tarjeta débito').slice(0, 40),
        merchant: String(t.merchant || 'Movimiento Gmail').slice(0, 120),
        note: String(t.note || '').slice(0, 300),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ''))
          ? t.date
          : new Date().toISOString().slice(0, 10),
      }));

    res.json({
      transactions: cleanTransactions,
      scannedCount: emailPayloads.length,
      skippedDuplicates,
    });
  } catch (error: any) {
    console.error('Error in /api/gmail/sync:', error);
    res.status(500).json({ error: error?.message || 'Error al analizar los correos de Gmail.' });
  }
});

// 3. Bank Statement Reconciliation Parser (PDF, Image, CSV, TXT)
app.post('/api/reconcile/parse', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en el servidor.' });
    }

    const {
      fileDataUrl,
      textContent,
      fileName = 'extracto',
      monthKey = new Date().toISOString().slice(0, 7),
      account = 'BBVA',
      customCategories = [],
    } = req.body || {};

    const validCategories = Array.from(
      new Set([
        ...CATEGORY_LIST,
        ...(Array.isArray(customCategories) ? customCategories.map(String).filter(Boolean) : []),
      ])
    );

    const instructions = `Eres un auditor financiero experto en extractos bancarios y de tarjetas de crédito (especialmente Colombia: BBVA, NuBank, Bancolombia, Davivienda, etc.).
Extrae TODOS los movimientos individuales del extracto adjunto para el mes ${monthKey} (cuenta ${account}).
Categorías EXACTAS permitidas: ${validCategories.join(', ')}

Reglas:
- Devuelve cada movimiento con monto positivo (sin signos negativos), indicando en "type" si es "expense" (cargo/compra/retiro/pago/interés/cuota de manejo), "income" (abono/consignación/nómina/interés ganado) o "transfer" (pago de tarjeta o traslado propio).
- Ignora filas de "Saldo anterior", "Saldo final", "Total compras", encabezados o pies de página en el arreglo "items".
- Formato de fecha estricto: YYYY-MM-DD (si el extracto solo trae día/mes, usa el año de ${monthKey}).
- Si es un extracto de TARJETA DE CRÉDITO, extrae también en "cardSummary" (si aparece en el encabezado del extracto): totalDebt (pago total / saldo total deuda), minimumPayment (pago mínimo), creditLimit (cupo total), interestRateEA (tasa efectiva anual en %), statementDay (día de corte 1-31) y dueDay (día límite de pago 1-31). Si algún dato no aparece, pon 0.`;

    const inputParts: any[] = [];
    const lowerFileName = String(fileName || '').toLowerCase();
    const isPdfFile = lowerFileName.endsWith('.pdf');
    if (typeof textContent === 'string' && textContent.trim().length > 0) {
      inputParts.push({
        type: 'text',
        text: `${instructions}\n\nArchivo (${fileName}):\n${textContent.slice(0, 45000)}`,
      });
    } else if (typeof fileDataUrl === 'string' && fileDataUrl.length > 30) {
      const { mimeType, data } = extractBase64Payload(fileDataUrl);
      if (!data || data.length < 24) {
        return res.status(400).json({
          error: 'El archivo subido está vacío o incompleto. Intenta subirlo de nuevo.',
        });
      }

      const buf = Buffer.from(data, 'base64');
      if (buf.length < 32) {
        return res.status(400).json({
          error: 'El archivo subido parece vacío o dañado. Verifica el archivo e inténtalo de nuevo.',
        });
      }

      const detectedMime = detectMimeFromBuffer(buf, mimeType);

      if (detectedMime === 'application/pdf' || isPdfFile) {
        if (detectedMime !== 'application/pdf') {
          return res.status(400).json({
            error:
              'Este archivo tiene extensión .pdf pero su contenido no es un PDF válido o está dañado. Prueba descargándolo nuevamente desde tu banco o sube un CSV/captura.',
          });
        }
        if (isEncryptedPdfBuffer(buf)) {
          return res.status(400).json({
            error:
              'Este extracto PDF está protegido con contraseña (algo muy común en BBVA, Nu o Bancolombia). Ábrelo con tu clave, elige "Imprimir → Guardar como PDF" para crear una copia sin contraseña y vuelve a subirlo, o usa la opción "Pegar texto del extracto".',
          });
        }
        inputParts.push({
          type: 'document',
          mime_type: 'application/pdf',
          data,
        });
      } else if (detectedMime.startsWith('image/')) {
        inputParts.push({
          type: 'image',
          mime_type: detectedMime,
          data,
        });
      } else {
        return res.status(400).json({
          error:
            'Formato no compatible. Sube un extracto en PDF sin contraseña, una imagen (JPG/PNG/WebP), un CSV/TXT, o pega el texto del extracto.',
        });
      }

      inputParts.push({
        type: 'text',
        text: `${instructions}\n\nArchivo adjunto: ${fileName}`,
      });
    } else {
      return res.status(400).json({ error: 'Sube un extracto en PDF, CSV, TXT o imagen.' });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputParts,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            detectedBank: { type: 'string' },
            periodNote: { type: 'string' },
            cardSummary: {
              type: 'object',
              properties: {
                totalDebt: { type: 'number' },
                minimumPayment: { type: 'number' },
                creditLimit: { type: 'number' },
                interestRateEA: { type: 'number' },
                statementDay: { type: 'integer' },
                dueDay: { type: 'integer' },
              },
            },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  date: { type: 'string' },
                  merchant: { type: 'string' },
                  amount: { type: 'number' },
                  type: { type: 'string', enum: ['expense', 'income', 'transfer'] },
                  category: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['date', 'merchant', 'amount', 'type', 'category', 'note'],
              },
            },
          },
          required: ['items'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{"items":[]}');
    const items = (Array.isArray(parsed.items) ? parsed.items : [])
      .filter((it: any) => Number(it.amount) > 0)
      .map((it: any) => ({
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(it.date || ''))
          ? it.date
          : `${monthKey}-15`,
        merchant: String(it.merchant || 'Movimiento extracto').slice(0, 120),
        amount: Math.round(Number(it.amount) * 100) / 100,
        type: ['expense', 'income', 'transfer'].includes(it.type) ? it.type : 'expense',
        category: validCategories.includes(it.category) ? it.category : 'Otros',
        note: String(it.note || `Extracto ${account}`).slice(0, 300),
      }));

    const rawCard = parsed.cardSummary || null;
    const cardSummary =
      rawCard &&
      (Number(rawCard.totalDebt) > 0 ||
        Number(rawCard.minimumPayment) > 0 ||
        Number(rawCard.creditLimit) > 0)
        ? {
            totalDebt: Math.max(0, Number(rawCard.totalDebt) || 0),
            minimumPayment: Math.max(0, Number(rawCard.minimumPayment) || 0),
            creditLimit: Math.max(0, Number(rawCard.creditLimit) || 0),
            interestRateEA: Math.max(0, Math.min(100, Number(rawCard.interestRateEA) || 0)),
            statementDay: Math.max(0, Math.min(31, Math.round(Number(rawCard.statementDay) || 0))),
            dueDay: Math.max(0, Math.min(31, Math.round(Number(rawCard.dueDay) || 0))),
          }
        : null;

    res.json({
      detectedBank: String(parsed.detectedBank || account).slice(0, 60),
      periodNote: String(parsed.periodNote || monthKey).slice(0, 80),
      cardSummary,
      items,
    });
  } catch (error: any) {
    console.error('Error in /api/reconcile/parse:', error);
    const rawMsg = String(error?.message || '');
    const isMediaError =
      error?.status === 400 ||
      rawMsg.toLowerCase().includes('empty, corrupted, or malformed') ||
      rawMsg.toLowerCase().includes('unable to process input');
    if (isMediaError) {
      return res.status(400).json({
        error:
          'No se pudo leer este archivo porque está protegido con contraseña, dañado o en un formato que el lector PDF no soporta. Si es un extracto bancario con clave, ábrelo y guárdalo con "Imprimir → Guardar como PDF", o copia y pega el texto del extracto aquí mismo.',
      });
    }
    res.status(500).json({ error: rawMsg || 'No se pudo leer el extracto bancario.' });
  }
});

// 3b. Credit Card Debt Payoff Coach
app.post('/api/debt/plan', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en el servidor.' });
    }

    const {
      catName = 'Miel',
      currency = 'COP',
      monthlyBudget = 0,
      strategy = 'avalanche',
      totalLiquid = 0,
      cards = [],
    } = req.body || {};

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Diseña un plan claro, realista y empático para pagar estas tarjetas de crédito en ${currency}:
Estrategia elegida: ${strategy === 'snowball' ? 'Bola de nieve (menor saldo primero)' : 'Avalancha (mayor tasa EA primero)'}
Presupuesto mensual para tarjetas: ${monthlyBudget} ${currency}
Liquidez disponible en bancos/efectivo: ${totalLiquid} ${currency}
Tarjetas: ${JSON.stringify(cards)}`,
      system_instruction: `Eres ${catName}, una gatica color crema experta en finanzas personales sin estrés en Colombia.
Da un diagnóstico honesto en 1 frase ("headline"), indica el nombre claro de la estrategia recomendada ("recommendedStrategy") y entrega exactamente 4 pasos concretos y accionables ("steps") sobre qué tarjeta pagar primero, cuánto abonar, cómo evitar intereses de mora/compra a cuotas y cómo usar los extractos mensuales para medir el avance.`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            recommendedStrategy: { type: 'string' },
            steps: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['headline', 'recommendedStrategy', 'steps'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      headline: String(parsed.headline || 'Con constancia y orden vas a bajar esa deuda mes a mes.'),
      recommendedStrategy: String(
        parsed.recommendedStrategy ||
          (strategy === 'snowball' ? 'Método Bola de nieve' : 'Método Avalancha')
      ),
      steps: Array.isArray(parsed.steps) ? parsed.steps.slice(0, 4).map(String) : [],
    });
  } catch (error: any) {
    console.error('Error in /api/debt/plan:', error);
    res.status(500).json({ error: error?.message || 'No se pudo generar el plan de pago.' });
  }
});

// 4. Financial Health Coach & Forecast Insight
app.post('/api/forecast/coach', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en el servidor.' });
    }

    const { catName = 'Miel', summary = {} } = req.body || {};

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Analiza este resumen financiero del mes y entrega un diagnóstico claro, empático y práctico para mejorar la salud financiera del usuario:\n${JSON.stringify(summary)}`,
      system_instruction: `Eres ${catName}, una gatica color crema experta en finanzas personales claras y sin estrés. Responde en español con 1 frase de diagnóstico honesto y exactamente 3 acciones concretas y realizables para este mes.`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            tips: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['headline', 'tips'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      headline: String(parsed.headline || 'Vamos ordenando tus números paso a paso.'),
      tips: Array.isArray(parsed.tips) ? parsed.tips.slice(0, 3).map(String) : [],
    });
  } catch (error: any) {
    console.error('Error in /api/forecast/coach:', error);
    res.status(500).json({ error: error?.message || 'No se pudo generar el consejo financiero.' });
  }
});

// 5. WhatsApp Cloud API Webhook + Quick Forward Parser
app.get('/api/whatsapp/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === 'subscribe' && expectedToken && token === expectedToken) {
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ error: 'Webhook verification failed.' });
});

app.post('/api/whatsapp/webhook', async (req, res) => {
  // Acknowledge webhook delivery per Meta Cloud API specification
  res.status(200).json({ received: true });
});

app.post('/api/whatsapp/parse', async (req, res) => {
  try {
    const {
      text = '',
      accounts = ['BBVA', 'TC BBVA', 'NU CUENTA AHORROS', 'Efectivo'],
      today = new Date().toISOString().slice(0, 10),
    } = req.body || {};

    if (!String(text).trim()) {
      return res.status(400).json({ error: 'Escribe o pega el mensaje de WhatsApp para analizar.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en el servidor.' });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Convierte este mensaje reenviado de WhatsApp o SMS bancario en una lista de transacciones financieras (puede haber 1 o varias líneas).
Fecha de hoy: ${today}
Cuentas válidas: ${accounts.join(', ')}
Categorías válidas EXACTAS: ${CATEGORY_LIST.join(', ')}

Mensaje:
${String(text).slice(0, 4000)}`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            transactions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['expense', 'income', 'transfer'] },
                  amount: { type: 'number' },
                  category: { type: 'string' },
                  account: { type: 'string' },
                  paymentType: { type: 'string' },
                  merchant: { type: 'string' },
                  note: { type: 'string' },
                  date: { type: 'string' },
                },
                required: ['type', 'amount', 'category', 'account', 'paymentType', 'merchant', 'note', 'date'],
              },
            },
          },
          required: ['transactions'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{"transactions":[]}');
    const transactions = (Array.isArray(parsed.transactions) ? parsed.transactions : [])
      .filter((t: any) => Number(t.amount) > 0)
      .map((t: any) => ({
        type: ['expense', 'income', 'transfer'].includes(t.type) ? t.type : 'expense',
        amount: Math.round(Number(t.amount) * 100) / 100,
        category: CATEGORY_LIST.includes(t.category) ? t.category : 'Otros',
        account: accounts.includes(t.account) ? t.account : accounts[0] || 'BBVA',
        paymentType: String(t.paymentType || 'Transferencia').slice(0, 40),
        merchant: String(t.merchant || 'WhatsApp').slice(0, 120),
        note: String(t.note || '').slice(0, 300),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || '')) ? t.date : today,
      }));

    res.json({ transactions });
  } catch (error: any) {
    console.error('Error in /api/whatsapp/parse:', error);
    res.status(500).json({ error: error?.message || 'No se pudo analizar el mensaje.' });
  }
});

// Mount Vite in dev or serve static dist in production
async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Miel Finanzas server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
