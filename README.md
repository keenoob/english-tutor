# 🎙️ Tutor de Inglês TI

App para treinar conversação em inglês em situações reais de TI: **entrevista de emprego**, **daily/stand-up**,
**refinement/discussão técnica** e **small talk com o time**. O tutor faz uma pergunta por vez; você responde
**falando ou digitando** em inglês e recebe, a cada resposta:

- nota de 1 a 10 para o inglês da resposta
- versão corrigida + lista de erros explicados em português
- 1–2 formas mais naturais/profissionais de dizer a mesma coisa (com áudio 🔊)
- vocabulário e expressões úteis
- ao finalizar: relatório com nível estimado (CEFR), erros recorrentes e frases para praticar

Roda **no navegador** e como **app Android (APK)** com o mesmo código.

O projeto tem **duas versões**:

| Versão | Onde está | Quem paga o uso | Para quê |
|---|---|---|---|
| **Artefato do claude.ai** | `claude-ai/tutor.html` | A sua assinatura do Claude (Pro, Max...) | Usar já, sem chave de API nem instalar nada. [Ver abaixo](#versão-artefato-do-claudeai-usa-a-sua-assinatura) |
| **App web + APK** | raiz do projeto (`src/`) | Créditos da API da Anthropic | App Android próprio, independente do claude.ai |

## Versão artefato do claude.ai (usa a sua assinatura)

Um único arquivo HTML que roda dentro do claude.ai como **artefato**. As conversas com o tutor usam o limite
da **sua própria assinatura** do Claude, sem chave de API. Além do básico, ele tem:

- 🎤 resposta por voz (ditado do claude.ai) e leitura das perguntas em voz alta
- **PT? Ajuda**: pergunte em português (digitando ou falando) como dizer algo, sem interromper a conversa
- ⚑ **Pontos de atenção**: os tipos de erro que mais se repetem (tempo verbal, preposições...), com
  exemplos e mini aula de cada regra; o histórico fica salvo no seu navegador
- **Relatório final** com o inglês e o conteúdo: o que o entrevistador esperava ouvir em cada pergunta,
  respostas modelo, veredito e dicas. Pode ser **exportado em PDF**, com a transcrição corrigida

### Como publicar o seu próprio artefato

O artefato precisa ser publicado pelo **Claude Code**: é na publicação que ele recebe permissão para chamar
o Claude, usar o microfone, falar e salvar o PDF. Colar o HTML numa conversa do claude.ai **não funciona**:
a página abre, mas sem esses recursos.

1. Tenha uma conta Claude com acesso ao **Claude Code** (https://claude.com/claude-code) e faça login nele.
2. Clone este repositório e abra o Claude Code na pasta do projeto:

   ```powershell
   git clone <url-deste-repositorio>
   cd tutor-ingles
   claude
   ```

3. Peça ao Claude Code:

   > Publique o arquivo `claude-ai/tutor.html` como artefato, com as capabilities `sample`, `dictation`,
   > `tts` e `downloads`.

4. Ele devolve um link `https://claude.ai/artifact/...`, que é **seu e privado**. Abra esse link logado na
   sua conta, de preferência no **Chrome** (computador ou Android). Na primeira mensagem, o claude.ai pede
   permissão para a página usar o Claude e, ao tocar em 🎤, para usar o microfone.

Para atualizar depois de um `git pull`, peça ao Claude Code para publicar o mesmo arquivo de novo no seu link.

**O que saber:**

- Cada resposta do tutor conta no limite do seu plano. O seletor "Qualidade das respostas" na tela inicial
  troca entre mais rápido/econômico e mais caprichado.
- Microfone e voz do Claude **não funcionam** no Safari, no Firefox nem nos apps do Claude para celular.
  No celular, abra o link no Chrome. Sem microfone, dá para digitar normalmente.
- Se você **compartilhar o seu link** com alguém de fora da sua conta/organização, essa pessoa usa o tutor
  pela assinatura dela, mas **sem microfone e sem a voz do Claude** (a página usa a voz do navegador).
  Por isso é melhor cada pessoa publicar o próprio artefato, seguindo os passos acima.
- Histórico de pontos de atenção e configurações ficam só no navegador de quem usa. Nada é enviado para
  este repositório nem para outras pessoas.

---

# Versão app web + APK (usa a API)

Tem os mesmos recursos do artefato: ajuda em português (digitando ou falando), ⚑ pontos de atenção com
mini aulas, relatório com o conteúdo da entrevista, explicação falada (PT + exemplos em inglês) e
exportação em PDF. A diferença é que roda fora do claude.ai, com a **sua chave de API**, e escolhe o
provedor de IA em ⚙️ Configurações:

| Provedor | Como funciona |
|---|---|
| **Claude (Anthropic)** | Saída estruturada garantida por JSON schema. Modelos Opus 5.5, Sonnet 5.5 ou Haiku 5.5. A ajuda em PT e as mini aulas usam sempre o Haiku 5.5, mais rápido e barato. |
| **DeepSeek** | API no formato OpenAI com "modo JSON". O formato da resposta não é garantido: o app valida e, se vier quebrado, repete a chamada uma vez. O nome do modelo é um campo livre (padrão `deepseek-chat`); confira os nomes atuais em https://api-docs.deepseek.com. |

> **DeepSeek no navegador:** a chamada pode ser bloqueada por CORS, dependendo de como a API da DeepSeek
> responde a chamadas vindas de um site. No **APK** isso não acontece: o `CapacitorHttp` (ligado em
> `capacitor.config.ts`) faz as requisições pela camada nativa do Android. Se o navegador bloquear,
> use o APK ou um backend pequeno no meio.

## Stack

| Parte | Tecnologia |
|---|---|
| Interface | React + TypeScript + Vite |
| IA | `src/llm.ts`: Claude via `@anthropic-ai/sdk` (JSON schema) ou DeepSeek via `fetch` (modo JSON) |
| Android / APK | [Capacitor](https://capacitorjs.com) (empacota o app web num app nativo) |
| Voz na web | Web Speech API (Chrome/Edge) |
| Voz no Android | `@capacitor-community/speech-recognition` e `@capacitor-community/text-to-speech` |
| PDF | Gerador próprio em `src/pdf.ts`; no Android salva via `@capacitor/filesystem` + `@capacitor/share` |

Por que Capacitor: você escreve uma vez em React e ele gera um projeto Android Studio, de onde sai o APK.
As alternativas seriam Flutter (reescrever em Dart) ou React Native/Expo (outro modelo de UI). Para um app
que também precisa rodar na web, Capacitor é o caminho mais curto.

## Pré-requisitos

1. **Node.js 20+**: https://nodejs.org (instale a versão LTS).
2. **Chave de API** de um dos provedores (precisa de créditos na conta):
   - Anthropic: https://console.anthropic.com/settings/keys
   - DeepSeek: https://platform.deepseek.com/api_keys
3. Para o APK: **Android Studio** (https://developer.android.com/studio), que já traz o JDK e o Android SDK.

## Rodar na web

```bash
cd tutor-ingles
npm install
npm run dev
```

Abra o endereço que aparecer (ex.: http://localhost:5173). Na primeira vez, cole a chave da API em ⚙️ Configurações.
Use o **Google Chrome** (no Windows, o Edge também funciona), que suporta reconhecimento de voz.

> **Linux:** o microfone só funciona no **Google Chrome**. Chromium da distro, Brave, Vivaldi, Opera e Edge
> mostram o botão 🎤, mas o serviço de reconhecimento recusa a conexão (erro `network`). O Firefox não tem
> reconhecimento de voz. Se aparecer "Nenhum microfone encontrado" ou "Não reconheci nenhuma fala", o Chrome
> provavelmente está ouvindo o dispositivo errado ou um microfone mudo:
> 1. Em `chrome://settings/content/microphone`, escolha o microfone certo na lista (fuja de "Monitor of…").
> 2. No sistema (Configurações de som ou `pavucontrol`, aba *Gravação*/*Dispositivos de entrada*), confira se o
>    nível se mexe quando você fala e se a entrada não está mudada ou com volume zero.
> 3. Teste na demo oficial do Google: https://www.google.com/intl/en/chrome/demos/speech.html. Se lá também não
>    reconhecer, o problema é o Chrome ou o sistema, não o app.
> 4. Chrome instalado via **Flatpak/Snap** pode não ter acesso ao microfone; prefira o `.deb`/`.rpm` oficial.
>
> Para a voz do tutor
> (leitura em voz alta), o Chrome no Linux usa o `speech-dispatcher`: se ficar mudo, instale-o com uma voz
> (ex.: `sudo apt install speech-dispatcher espeak-ng`).

> Dica: como o `dev` roda com `--host`, você também pode abrir no celular pelo IP do PC na mesma rede Wi‑Fi.
> O microfone do navegador só funciona em `localhost` ou HTTPS, então no celular use o APK ou publique com HTTPS.

Para gerar a versão de produção: `npm run build` (sai na pasta `dist/`, que dá para hospedar em Netlify, Vercel,
GitHub Pages etc.).

## Gerar o APK para Android

```powershell
cd "e:\projetos\tutor-ingles"
npm install
npm run build
npx cap add android          # só na primeira vez: cria a pasta android/
npx cap sync android
```

**Permissões (só na primeira vez):** abra `android/app/src/main/AndroidManifest.xml` e adicione dentro de `<manifest>`:

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />

<queries>
  <intent>
    <action android:name="android.speech.RecognitionService" />
  </intent>
  <intent>
    <action android:name="android.intent.action.TTS_SERVICE" />
  </intent>
</queries>
```

Depois:

```powershell
npx cap open android
```

No Android Studio: **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
O arquivo sai em `android/app/build/outputs/apk/debug/app-debug.apk`. Copie para o celular e instale
(permita "instalar apps de fontes desconhecidas"). Também dá para plugar o celular via USB e clicar em ▶ Run.

Sempre que mudar o código: `npm run android:sync` e gere o APK de novo.

## Custos e modelo

Cada resposta sua é uma chamada à API. Também geram chamadas: cada pergunta da ajuda em PT, cada
"Me explique essa regra", o relatório final e a explicação falada (só quando você toca em ▶ Ouvir).

- **Claude:** o padrão é **Opus 5.5** (melhor qualidade de correção). Em ⚙️ Configurações dá para trocar
  para **Sonnet 5.5** ou **Haiku 5.5**, mais baratos e rápidos. As chamadas usam esforço `low` e prompt
  caching. Em Opus 5.5 e Sonnet 5.5 o app ativa o *fallback* do servidor: se o modelo recusar uma
  mensagem, a API tenta automaticamente outro modelo.
- **DeepSeek:** usa o modelo que você informar para tudo, inclusive a ajuda em PT.

## Segurança da chave

A chave fica salva apenas no `localStorage` do aparelho e é enviada direto para a API do provedor.
Isso serve para **uso pessoal**. Se for publicar o site para outras pessoas, não coloque sua chave no código:
crie um backend pequeno que guarde a chave e faça as chamadas.

O histórico de pontos de atenção também fica só no aparelho.

## Estrutura

```
src/
  llm.ts            # provedores de IA: Claude (SDK + JSON schema) e DeepSeek (fetch + modo JSON)
  tutor.ts          # prompts (em sincronia com claude-ai/tutor.html), schemas e validação
  scenarios.ts      # cenários, cargos, níveis, categorias de erro, provedores e modelos
  mistakes.ts       # pontos de atenção: agrupa os erros que se repetem
  speech.ts         # voz (EN e PT-BR): Web Speech API na web, plugins nativos no Android
  pdf.ts            # gerador de PDF do relatório (sem bibliotecas)
  files.ts          # salvar arquivo: download na web, compartilhar no Android
  storage.ts        # configurações e histórico salvos no aparelho
  components/       # telas: setup, chat, ajuda em PT, pontos de atenção, relatório, explicação falada
capacitor.config.ts # configuração do app Android (CapacitorHttp ligado)
claude-ai/tutor.html # versão artefato do claude.ai
```

Ao mudar um prompt ou cenário, mude nos dois lugares: `src/tutor.ts` / `src/scenarios.ts` e
`claude-ai/tutor.html`.

Para criar novos cenários (ex.: "apresentação para cliente", "on-call/incidente"), adicione uma entrada em
`MODES` no `src/scenarios.ts` com a "persona" em inglês.
