# VideoDL — Downloader de Vídeos Premium Standalone ⚡

**VideoDL** é um aplicativo de download de vídeos e áudios universal e super veloz, construído sobre um design dark premium com estética de vidro translúcido (*glassmorphism*). Ele permite obter mídias de praticamente qualquer plataforma moderna (como YouTube, TikTok, Twitter/X, Instagram, Facebook e mais) com total controle de qualidade.

O aplicativo é **totalmente portátil** e autocontido. Ao ser compilado, ele gera um único executável que roda em qualquer computador Windows com zero dependências externas ou instalações adicionais necessárias (sem necessidade de instalar Node.js, Python, FFmpeg ou bibliotecas).

---

## ✨ Funcionalidades Principais

- **Design Premium Estilo Vidro**: Interface ultra-moderna escura com efeitos de desfoque translúcido, gradientes vibrantes e micro-animações interativas de hover e carregamento.
- **Análise Dinâmica de Qualidades**: Ao colar e analisar um link, o aplicativo consulta a fonte e gera botões reais com todas as resoluções que aquele vídeo específico possui disponíveis (ex: `1080p`, `720p`, `480p`, etc.).
- **Indicador HD Automático**: As resoluções de alta definição (`1080p` ou superiores) recebem um destaque especial com uma borda brilhante e o selo **HD Badge**.
- **Taxas de Bits MP3 Selecionáveis**: Extração avançada de áudio que permite escolher entre três níveis de qualidade e compressão:
  - 💎 **MP3 (320k)** — Qualidade Ultra (Fidelidade máxima, ideal para música).
  - ⚖️ **MP3 (192k)** — Qualidade Padrão (Melhor equilíbrio entre tamanho e áudio).
  - 🍃 **MP3 (128k)** — Qualidade Básica (Altamente compactado, arquivo muito leve).
- **Integração Total com Desktop**:
  - Acompanhe o progresso do download em tempo real (porcentagem, velocidade de download, tamanho total e tempo estimado).
  - Botões rápidos de **Open File** (abrir o arquivo baixado) e **Open Folder** (abrir a pasta onde o arquivo foi salvo no Explorer).
  - Histórico persistente local das últimas mídias baixadas para acesso rápido.

---

## 📦 Estrutura Portátil Standalone (Compilado)

Quando você gera o aplicativo portátil para distribuição, ele cria uma suite compacta que funciona em qualquer PC:

- **`VideoDownloader.exe`**: O servidor Express e toda a interface HTML/CSS/JS compilados em um único arquivo binário. Ao dar duplo clique, ele inicia o servidor local e abre o navegador automaticamente na página da aplicação.
- **`yt-dlp.exe`**: O motor de extração de mídias de alta performance executado de forma transparente em segundo plano.
- **`ffmpeg.exe` / `ffprobe.exe`**: Executáveis portáteis que unem as trilhas de vídeo e áudio separadas de alta definição ou convertem fluxos de dados para MP3 puro.
- **`downloads/`**: Pasta criada localmente na raiz de onde o executável foi aberto, onde são salvos todos os seus downloads.

---

## 🛠️ Como Executar e Desenvolver Localmente

Se você deseja rodar o projeto em modo de desenvolvimento ou fazer modificações no código fonte:

### Pré-requisitos
- Ter o [Node.js](https://nodejs.org/) instalado no seu computador.
- Ter o Python instalado no sistema (apenas para modo dev, usado para executar a biblioteca de testes `yt-dlp`).

### Instalação
1. Clone o repositório ou baixe o código fonte.
2. Abra um terminal na pasta do projeto e instale as dependências:
   ```bash
   npm install
   ```

### Executar em Modo Dev
Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
O console exibirá o endereço local. Abra o navegador em `http://localhost:3000`.

---

## 🚀 Como Compilar o Executável Standalone (.exe)

Para criar o seu pacote portátil sem instalações (como o que foi gerado):

1. Execute o comando de compilação automatizado:
   ```bash
   npm run build
   ```
2. Este script irá:
   - Limpar e preparar os diretórios.
   - Compilar o código JavaScript e os recursos da pasta `public` em um executável `VideoDownloader.exe` usando `pkg`.
   - Obter automaticamente o `yt-dlp.exe` atualizado.
   - Baixar e extrair os binários do `ffmpeg.exe` e `ffprobe.exe` das fontes oficiais de forma nativa.
   - Copiar todos os executáveis prontos **diretamente para a pasta raiz** do seu projeto para fácil execução.

Depois de concluído, você pode simplesmente mover os arquivos `.exe` para qualquer computador e dar dois cliques em **`VideoDownloader.exe`**!

---

## 🛠️ Tecnologias Utilizadas

- **Frontend**: Vanilla HTML5, Vanilla CSS3 (com variáveis CSS e animações personalizadas), JavaScript (ES6).
- **Backend**: Node.js, Express, Cors.
- **Motores**: `yt-dlp` (Engine de download), `FFmpeg` (Conversão e merge de streams).
- **Compilador**: `@vercel/pkg` (Empacotador de binários virtuais).

---

Desenvolvido para oferecer a melhor e mais elegante experiência de download local!
