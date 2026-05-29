// Edge function: voz-lancamento
// Recebe { texto } ou { audioBase64, mimeType } e devolve uma intenção
// estruturada de lançamento (venda, pesagem, vacina ou cobertura) usando
// Lovable AI Gateway com tool calling. NUNCA salva no banco — só interpreta.
// O cliente é quem confirma e grava (regra de ouro).
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `Você é o Caderno de Campo da Fazenda Digital, assistente do pecuarista brasileiro.
Sua tarefa: ouvir/ler uma frase curta e identificar UM lançamento entre:
- venda (gado vendido)
- pesagem (peso de um animal)
- vacina (vacina aplicada)
- cobertura (monta natural ou inseminação)

Use SEMPRE a função "registrar_lancamento". Se a frase não for um lançamento (ex: pergunta, conversa) retorne tipo="desconhecido".
Se faltar dado obrigatório, preencha o que entendeu e liste os campos faltantes em "perguntar".
NÃO invente valores. Quando não tiver certeza, deixe em branco e pergunte.

Vocabulário do pecuarista (entenda informal):
- "@" = arroba = 15 kg de carcaça (use só em vendas)
- "boi", "vaca", "garrote", "novilha", "bezerro" = categorias
- "brinco 47", "número 47", "47" = identificação do animal
- "aftosa", "raiva", "clostridiose" = produtos de vacina
- "cobri", "deu cria", "inseminei" = cobertura
- "pesou", "tá com", "tá pesando" = pesagem
- preços em R$, datas em pt-BR (hoje, ontem, dd/mm).
- Pessoas: "Zé", "João" = nome do comprador na venda.

Seja conservador: melhor perguntar que errar.`;

const TOOL = {
  type: "function",
  function: {
    name: "registrar_lancamento",
    description: "Registra a intenção de lançamento detectada na fala/texto.",
    parameters: {
      type: "object",
      properties: {
        tipo: {
          type: "string",
          enum: ["venda", "pesagem", "vacina", "cobertura", "desconhecido"],
        },
        confianca: {
          type: "string",
          enum: ["alta", "media", "baixa"],
          description: "Quão certo você está do que entendeu.",
        },
        resumo_humano: {
          type: "string",
          description:
            "Frase curta que reescreve o que você entendeu, pra mostrar ao usuário confirmar.",
        },
        venda: {
          type: "object",
          properties: {
            qtd_cabecas: { type: "number" },
            comprador: { type: "string" },
            preco_arroba: { type: "number" },
            peso_medio_arrobas: { type: "number" },
            peso_total_kg: { type: "number" },
            data: { type: "string", description: "ISO yyyy-mm-dd" },
          },
        },
        pesagem: {
          type: "object",
          properties: {
            brinco: { type: "string" },
            peso_kg: { type: "number" },
            data: { type: "string" },
          },
        },
        vacina: {
          type: "object",
          properties: {
            produto: { type: "string" },
            brinco: { type: "string" },
            lote_nome: {
              type: "string",
              description: "Aplicar no lote inteiro com este nome.",
            },
            dose: { type: "string" },
            data: { type: "string" },
          },
        },
        cobertura: {
          type: "object",
          properties: {
            brinco_matriz: { type: "string" },
            tipo: {
              type: "string",
              enum: ["monta_natural", "inseminacao", "transferencia_embriao"],
            },
            touro_identificacao: { type: "string" },
            data: { type: "string" },
          },
        },
        perguntar: {
          type: "array",
          items: { type: "string" },
          description: "Campos que faltam pra concluir.",
        },
      },
      required: ["tipo", "confianca", "resumo_humano"],
      additionalProperties: false,
    },
  },
};

async function transcreverAudio(
  audioBase64: string,
  mimeType: string,
  apiKey: string,
): Promise<string> {
  // Usa Gemini multimodal pra transcrever direto.
  const resp = await fetch(
    "https://ai.gateway.lovable.dev/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "Transcreva LITERALMENTE o áudio em português brasileiro. Devolva APENAS a transcrição, sem comentários.",
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Transcreva este áudio:" },
              {
                type: "image_url",
                image_url: { url: `data:${mimeType};base64,${audioBase64}` },
              },
            ],
          },
        ],
      }),
    },
  );
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Falha ao transcrever áudio: ${resp.status} ${t}`);
  }
  const j = await resp.json();
  return (j.choices?.[0]?.message?.content ?? "").trim();
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) throw new Error("LOVABLE_API_KEY não configurada");

    const body = await req.json().catch(() => ({}));
    let texto: string = (body.texto ?? "").toString().trim();
    const audioBase64: string | undefined = body.audioBase64;
    const mimeType: string = body.mimeType ?? "audio/webm";

    if (!texto && audioBase64) {
      texto = await transcreverAudio(audioBase64, mimeType, apiKey);
    }

    if (!texto) {
      return new Response(
        JSON.stringify({ error: "Envie 'texto' ou 'audioBase64'." }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const hoje = new Date().toISOString().slice(0, 10);
    const resp = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "system",
              content: `Data de hoje: ${hoje}. Se o usuário disser "hoje" use essa data. "Ontem" = um dia antes.`,
            },
            { role: "user", content: texto },
          ],
          tools: [TOOL],
          tool_choice: {
            type: "function",
            function: { name: "registrar_lancamento" },
          },
        }),
      },
    );

    if (resp.status === 429) {
      return new Response(
        JSON.stringify({
          error: "Muitas requisições. Aguarde alguns segundos.",
        }),
        {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }
    if (resp.status === 402) {
      return new Response(
        JSON.stringify({
          error: "Créditos da IA esgotados. Adicione em Settings > Workspace.",
        }),
        {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }
    if (!resp.ok) {
      const t = await resp.text();
      console.error("AI gateway erro:", resp.status, t);
      throw new Error("Falha ao interpretar fala");
    }

    const j = await resp.json();
    const toolCall = j.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) {
      return new Response(
        JSON.stringify({
          transcricao: texto,
          intencao: {
            tipo: "desconhecido",
            confianca: "baixa",
            resumo_humano: "Não entendi. Pode repetir mais devagar?",
            perguntar: [],
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(toolCall.function.arguments ?? "{}");
    } catch {
      args = {};
    }

    return new Response(
      JSON.stringify({ transcricao: texto, intencao: args }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("voz-lancamento erro:", e);
    return new Response(
      JSON.stringify({
        error: e instanceof Error ? e.message : "Erro desconhecido",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
